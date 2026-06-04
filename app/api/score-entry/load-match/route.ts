import { NextRequest, NextResponse } from "next/server";
import {
  allocateStrokesPerHole,
  buildLowestBaselineStrokes,
  calculatePlayingHandicap,
  type HoleStroke,
} from "@/lib/golf/handicap";
import { supabaseServer } from "@/lib/supabaseServer";
import {
  calculateMatchResults,
  calculateNassauResults,
  calculateFoursomeSumResult,
} from "@/lib/golf/match-engine";

type MatchPlayer = {
  id: string;
  name: string;
  handicap_index: number | null;
};

type MatchRow = {
  id: string;
  round_id: string;
  ghost_team: "A" | "B" | null;
  is_locked: boolean | null;
  locked_at: string | null;
  team_a1: MatchPlayer | null;
  team_a2: MatchPlayer | null;
  team_b1: MatchPlayer | null;
  team_b2: MatchPlayer | null;
  round: {
    id: string;
    event_id: string;
    round_number: number;
    date: string | null;
    course_name: string;
    tees_name: string;
    slope: number;
    rating: number;
    par: number;
    handicap_allowance_pct: number;
    round_format:
      | "standard"
      | "team_only"
      | "team_only_3v3"
      | "nassau"
      | "foursome_sum2"
      | "friday_combined";
    is_locked: boolean;
    locked_at: string | null;
  } | null;
};

type CourseRow = {
  id: string;
  name: string;
  tees: string | null;
};

type HoleRow = {
  hole_number: number;
  par: number;
  stroke_index: number;
  yardage: number | null;
};

type HoleScoreRow = {
  match_id?: string;
  player_id: string;
  hole_number: number;
  gross_score: number;
};

type LoadedPlayer = {
  id: string;
  name: string;
  side: "A" | "B";
  slot: "a1" | "a2" | "b1" | "b2";
  handicap_index: number | null;
  course_handicap: number | null;
};

type Marker = {
  hole_number: number;
  winner: "A" | "B" | "HALVE" | null;
};

function buildStatusFromMarkers(markers: Marker[], totalHoles: number) {
  let holesWonA = 0;
  let holesWonB = 0;
  let holesPlayed = 0;

  for (const marker of markers) {
    if (marker.winner === null) continue;
    holesPlayed++;

    if (marker.winner === "A") holesWonA++;
    if (marker.winner === "B") holesWonB++;
  }

  const diff = holesWonA - holesWonB;
  const holesRemaining = totalHoles - holesPlayed;

  if (Math.abs(diff) > holesRemaining) {
    const winner = diff > 0 ? "Team A" : "Team B";
    return `${winner} wins ${Math.abs(diff)} & ${holesRemaining}`;
  }

  if (diff === 0) return "All Square";
  if (diff > 0) return `Team A ${diff} Up`;
  return `Team B ${Math.abs(diff)} Up`;
}

function computeCombined3v3Markers(
  holes: HoleRow[],
  scoresByHole: Record<number, Record<string, number>>,
  allPlayers: LoadedPlayer[],
  teamStrokesReceived: Record<string, Record<number, number>>
) {
  const teamAPlayers = allPlayers.filter((p) => p.side === "A");
  const teamBPlayers = allPlayers.filter((p) => p.side === "B");

  const markers: Marker[] = [];

  for (const hole of holes) {
    const holeScores = scoresByHole[hole.hole_number];
    if (!holeScores) {
      markers.push({ hole_number: hole.hole_number, winner: null });
      continue;
    }

    let bestANet: number | null = null;
    let bestBNet: number | null = null;

    for (const p of teamAPlayers) {
      const gross = holeScores[p.id];
      if (gross == null) continue;

      const strokes = teamStrokesReceived[p.id]?.[hole.hole_number] ?? 0;
      const net = gross - strokes;

      if (bestANet === null || net < bestANet) {
        bestANet = net;
      }
    }

    for (const p of teamBPlayers) {
      const gross = holeScores[p.id];
      if (gross == null) continue;

      const strokes = teamStrokesReceived[p.id]?.[hole.hole_number] ?? 0;
      const net = gross - strokes;

      if (bestBNet === null || net < bestBNet) {
        bestBNet = net;
      }
    }

    if (bestANet === null || bestBNet === null) {
      markers.push({ hole_number: hole.hole_number, winner: null });
      continue;
    }

    if (bestANet < bestBNet) {
      markers.push({ hole_number: hole.hole_number, winner: "A" });
    } else if (bestBNet < bestANet) {
      markers.push({ hole_number: hole.hole_number, winner: "B" });
    } else {
      markers.push({ hole_number: hole.hole_number, winner: "HALVE" });
    }
  }

  return {
    markers,
    status: buildStatusFromMarkers(markers, holes.length),
  };
}

async function findCourseForRound(
  eventId: string,
  courseName: string,
  teesName: string
) {
  const db = supabaseServer();

  const exact = await db
    .from("courses")
    .select("id, name, tees")
    .eq("event_id", eventId)
    .eq("name", courseName)
    .eq("tees", teesName)
    .maybeSingle<CourseRow>();

  if (exact.error) {
    return { course: null, error: exact.error.message };
  }

  if (exact.data) {
    return { course: exact.data, error: null };
  }

  const fallback = await db
    .from("courses")
    .select("id, name, tees")
    .eq("event_id", eventId)
    .eq("name", courseName)
    .limit(2);

  if (fallback.error) {
    return { course: null, error: fallback.error.message };
  }

  if ((fallback.data ?? []).length === 1) {
    return { course: fallback.data![0] as CourseRow, error: null };
  }

  if ((fallback.data ?? []).length > 1) {
    return {
      course: null,
      error: `Multiple courses found for ${courseName}; tees ${teesName} did not resolve uniquely.`,
    };
  }

  return {
    course: null,
    error: `Course ${courseName} (${teesName}) was not found for this event.`,
  };
}

export async function GET(req: NextRequest) {
  const matchId = req.nextUrl.searchParams.get("match_id")?.trim();

  if (!matchId) {
    return NextResponse.json({ error: "Missing match_id" }, { status: 400 });
  }

  const db = supabaseServer();

  const { data: match, error: matchError } = await db
    .from("round_matches")
    .select(
      `
        id,
        round_id,
        ghost_team,
        is_locked,
        locked_at,
        team_a1:team_a1_player_id ( id, name, handicap_index ),
        team_a2:team_a2_player_id ( id, name, handicap_index ),
        team_b1:team_b1_player_id ( id, name, handicap_index ),
        team_b2:team_b2_player_id ( id, name, handicap_index ),
        round:round_id (
          id,
          event_id,
          round_number,
          date,
          course_name,
          tees_name,
          slope,
          rating,
          par,
          handicap_allowance_pct,
          round_format,
          is_locked,
          locked_at
        )
      `
    )
    .eq("id", matchId)
    .single<MatchRow>();

  if (matchError) {
    return NextResponse.json({ error: matchError.message }, { status: 500 });
  }

  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  if (!match.round) {
    return NextResponse.json(
      { error: "Match is missing round metadata" },
      { status: 500 }
    );
  }

  const courseLookup = await findCourseForRound(
    match.round.event_id,
    match.round.course_name,
    match.round.tees_name
  );

  if (courseLookup.error || !courseLookup.course) {
    return NextResponse.json(
      { error: courseLookup.error ?? "Course not found" },
      { status: 404 }
    );
  }

  const [holesResult, scoresResult] = await Promise.all([
    db
  .from("course_holes")
  .select("hole_number, par, stroke_index, yardage")
  .eq("course_id", courseLookup.course.id)
  .order("hole_number"),
    db
      .from("hole_scores")
      .select("player_id, hole_number, gross_score")
      .eq("match_id", matchId)
      .order("hole_number", { ascending: true }),
  ]);

  if (holesResult.error) {
    return NextResponse.json({ error: holesResult.error.message }, { status: 500 });
  }

  if (scoresResult.error) {
    return NextResponse.json({ error: scoresResult.error.message }, { status: 500 });
  }

  const holes = (holesResult.data ?? []) as HoleRow[];
  const holeStrokeInfo: HoleStroke[] = holes.map((hole) => ({
    hole_number: hole.hole_number,
    stroke_index: hole.stroke_index,
  }));

  const playerSlots = [
    { side: "A" as const, slot: "a1" as const, player: match.team_a1 },
    { side: "A" as const, slot: "a2" as const, player: match.team_a2 },
    { side: "B" as const, slot: "b1" as const, player: match.team_b1 },
    { side: "B" as const, slot: "b2" as const, player: match.team_b2 },
  ];

  const courseHandicaps: Record<string, number | null> = {};
  const strokesReceived: Record<string, Record<number, number>> = {};

  const players: LoadedPlayer[] = playerSlots
    .filter((entry) => entry.player)
    .map((entry) => {
      const handicapIndex = entry.player!.handicap_index;

      const courseHandicap =
        handicapIndex === null
          ? null
          : calculatePlayingHandicap(
              handicapIndex,
              match.round!.slope,
              match.round!.rating,
              match.round!.par,
              match.round!.handicap_allowance_pct
            );

      courseHandicaps[entry.player!.id] = courseHandicap;

      return {
        id: entry.player!.id,
        name: entry.player!.name,
        side: entry.side,
        slot: entry.slot,
        handicap_index: handicapIndex,
        course_handicap: courseHandicap,
      };
    });

  const zeroStrokeMap = Object.fromEntries(
    holes.map((hole) => [hole.hole_number, 0])
  ) as Record<number, number>;

  const teamStrokesReceived: Record<string, Record<number, number>> = {};
  const validHandicaps = Object.values(courseHandicaps).filter(
    (h): h is number => h !== null
  );

  const lowestTeamHandicap =
    validHandicaps.length > 0 ? Math.min(...validHandicaps) : 0;

  for (const player of players) {
    const courseHandicap = courseHandicaps[player.id];
    const strokes =
      courseHandicap === null
        ? 0
        : Math.max(0, courseHandicap - lowestTeamHandicap);

    teamStrokesReceived[player.id] =
      strokes === 0
        ? zeroStrokeMap
        : allocateStrokesPerHole(strokes, holeStrokeInfo);
  }

  const singles1StrokesReceived: Record<string, Record<number, number>> = {};
  const a1 = players.find((p) => p.slot === "a1");
  const b1 = players.find((p) => p.slot === "b1");

  if (a1 && b1) {
    const a1Hcp = courseHandicaps[a1.id];
    const b1Hcp = courseHandicaps[b1.id];
    const base =
      a1Hcp !== null && b1Hcp !== null ? Math.min(a1Hcp, b1Hcp) : 0;

    for (const p of [a1, b1]) {
      const hcp = courseHandicaps[p.id];
      const strokes = hcp === null ? 0 : Math.max(0, hcp - base);

      singles1StrokesReceived[p.id] =
        strokes === 0
          ? zeroStrokeMap
          : allocateStrokesPerHole(strokes, holeStrokeInfo);
    }
  }

  const singles2StrokesReceived: Record<string, Record<number, number>> = {};
  const a2 = players.find((p) => p.slot === "a2");
  const b2 = players.find((p) => p.slot === "b2");

  if (a2 && b2) {
    const a2Hcp = courseHandicaps[a2.id];
    const b2Hcp = courseHandicaps[b2.id];
    const base =
      a2Hcp !== null && b2Hcp !== null ? Math.min(a2Hcp, b2Hcp) : 0;

    for (const p of [a2, b2]) {
      const hcp = courseHandicaps[p.id];
      const strokes = hcp === null ? 0 : Math.max(0, hcp - base);

      singles2StrokesReceived[p.id] =
        strokes === 0
          ? zeroStrokeMap
          : allocateStrokesPerHole(strokes, holeStrokeInfo);
    }
  }

  for (const player of players) {
    strokesReceived[player.id] = teamStrokesReceived[player.id] ?? zeroStrokeMap;
  }

  const scoresByHole: Record<number, Record<string, number>> = {};

  for (const row of (scoresResult.data ?? []) as HoleScoreRow[]) {
    const holeKey = row.hole_number;
    if (!scoresByHole[holeKey]) {
      scoresByHole[holeKey] = {};
    }
    scoresByHole[holeKey][row.player_id] = row.gross_score;
  }

  let matchResults = calculateMatchResults(
    holes,
    scoresByHole,
    teamStrokesReceived,
    singles1StrokesReceived,
    singles2StrokesReceived,
    players,
    match.round.round_format ?? "standard"
  );

  // Nassau: compute front 9 / back 9 / total 18 from the same low-of-4 strokes
  // already built above. Slot-based sides; reuses the untouched best-ball engine.
  let nassau:
    | {
        front: { status: string; markers: Marker[] };
        back: { status: string; markers: Marker[] };
        total: { status: string; markers: Marker[] };
      }
    | null = null;

  if (
    match.round.round_format === "nassau" ||
    match.round.round_format === "friday_combined"
  ) {
    const r = calculateNassauResults(
      holes,
      scoresByHole,
      teamStrokesReceived,
      players
    );
    nassau = {
      front: { status: r.front.status, markers: r.front.markers },
      back: { status: r.back.status, markers: r.back.markers },
      total: { status: r.total.status, markers: r.total.markers },
    };
  }

  // Friday combined: the foursome-vs-foursome match (Foursome A vs Foursome B)
  // computed from the SAME entered scores, in a separate pass. Filled in below.
  let foursome: { status: string; markers: Marker[] } | null = null;

  // Low-of-8 stroke allocation for the on-screen players (friday_combined only),
  // so the page can show BOTH the Nassau (low-of-4) and Team Match (low-of-8)
  // stroke hints. Stays null for every other format.
  let foursomeStrokesReceived: Record<string, Record<number, number>> | null =
    null;

  // For 3v3 team-only rounds, override the displayed team status/markers so they
  // reflect the combined result across both groups in the round.
  if (match.round.round_format === "team_only_3v3") {
    const { data: roundMatches, error: roundMatchesError } = await db
      .from("round_matches")
      .select(
        `
          id,
          team_a1:team_a1_player_id ( id, name, handicap_index ),
          team_a2:team_a2_player_id ( id, name, handicap_index ),
          team_b1:team_b1_player_id ( id, name, handicap_index ),
          team_b2:team_b2_player_id ( id, name, handicap_index )
        `
      )
      .eq("round_id", match.round_id)
      .order("created_at");

    if (!roundMatchesError && roundMatches) {
      const roundMatchIds = roundMatches.map((m: any) => m.id);

      const { data: roundScores, error: roundScoresError } = await db
        .from("hole_scores")
        .select("match_id, player_id, hole_number, gross_score")
        .in("match_id", roundMatchIds);

      if (!roundScoresError) {
        const allPlayersMap = new Map<string, LoadedPlayer>();

        for (const rm of roundMatches as any[]) {
          const slots = [
            { side: "A" as const, slot: "a1" as const, player: rm.team_a1 },
            { side: "A" as const, slot: "a2" as const, player: rm.team_a2 },
            { side: "B" as const, slot: "b1" as const, player: rm.team_b1 },
            { side: "B" as const, slot: "b2" as const, player: rm.team_b2 },
          ];

          for (const entry of slots) {
            if (!entry.player) continue;
            if (allPlayersMap.has(entry.player.id)) continue;

            const handicapIndex = entry.player.handicap_index;
            const courseHandicap =
              handicapIndex === null
                ? null
                : calculatePlayingHandicap(
                    handicapIndex,
                    match.round.slope,
                    match.round.rating,
                    match.round.par,
                    match.round.handicap_allowance_pct
                  );

            courseHandicaps[entry.player.id] = courseHandicap;

            allPlayersMap.set(entry.player.id, {
              id: entry.player.id,
              name: entry.player.name,
              side: entry.side,
              slot: entry.slot,
              handicap_index: handicapIndex,
              course_handicap: courseHandicap,
            });
          }
        }

        const allPlayers = Array.from(allPlayersMap.values());

        const combinedTeamStrokesReceived: Record<string, Record<number, number>> = {};
        const combinedValidHandicaps = allPlayers
          .map((p) => p.course_handicap)
          .filter((h): h is number => h !== null);

        const combinedLowestTeamHandicap =
          combinedValidHandicaps.length > 0
            ? Math.min(...combinedValidHandicaps)
            : 0;

        for (const player of allPlayers) {
          const courseHandicap = player.course_handicap;
          const strokes =
            courseHandicap === null
              ? 0
              : Math.max(0, courseHandicap - combinedLowestTeamHandicap);

          combinedTeamStrokesReceived[player.id] =
            strokes === 0
              ? zeroStrokeMap
              : allocateStrokesPerHole(strokes, holeStrokeInfo);
        }

        const combinedScoresByHole: Record<number, Record<string, number>> = {};

        for (const row of (roundScores ?? []) as HoleScoreRow[]) {
          const holeKey = row.hole_number;
          if (!combinedScoresByHole[holeKey]) {
            combinedScoresByHole[holeKey] = {};
          }
          combinedScoresByHole[holeKey][row.player_id] = row.gross_score;
        }

        const combined = computeCombined3v3Markers(
          holes,
          combinedScoresByHole,
          allPlayers,
          combinedTeamStrokesReceived
        );

        matchResults = {
          ...matchResults,
          teamMatch: {
            ...matchResults.teamMatch,
            status: combined.status,
            markers: combined.markers,
          },
        };
      }
    }
  }

  // Foursome vs Foursome (sum of two best nets): one combined 18-hole match
  // across all 8 players in the round, off a single low-of-8 baseline. Mirrors
  // the 3v3 "two rows combined" gather, but uses the sum-of-two-best rule and a
  // true low-of-8 baseline (shared helpers), and overrides the displayed strokes
  // so the on-screen "Gets N" hints match that baseline.
  if (match.round.round_format === "foursome_sum2") {
    const { data: roundMatches, error: roundMatchesError } = await db
      .from("round_matches")
      .select(
        `
          id,
          team_a1:team_a1_player_id ( id, name, handicap_index ),
          team_a2:team_a2_player_id ( id, name, handicap_index ),
          team_b1:team_b1_player_id ( id, name, handicap_index ),
          team_b2:team_b2_player_id ( id, name, handicap_index )
        `
      )
      .eq("round_id", match.round_id)
      .order("created_at");

    if (!roundMatchesError && roundMatches) {
      const roundMatchIds = roundMatches.map((m: any) => m.id);

      const { data: roundScores, error: roundScoresError } = await db
        .from("hole_scores")
        .select("match_id, player_id, hole_number, gross_score")
        .in("match_id", roundMatchIds);

      if (!roundScoresError) {
        const allPlayersMap = new Map<string, LoadedPlayer>();

        for (const rm of roundMatches as any[]) {
          const slots = [
            { side: "A" as const, slot: "a1" as const, player: rm.team_a1 },
            { side: "A" as const, slot: "a2" as const, player: rm.team_a2 },
            { side: "B" as const, slot: "b1" as const, player: rm.team_b1 },
            { side: "B" as const, slot: "b2" as const, player: rm.team_b2 },
          ];

          for (const entry of slots) {
            if (!entry.player) continue;
            if (allPlayersMap.has(entry.player.id)) continue;

            const handicapIndex = entry.player.handicap_index;
            allPlayersMap.set(entry.player.id, {
              id: entry.player.id,
              name: entry.player.name,
              side: entry.side,
              slot: entry.slot,
              handicap_index: handicapIndex,
              course_handicap:
                handicapIndex === null
                  ? null
                  : calculatePlayingHandicap(
                      handicapIndex,
                      match.round.slope,
                      match.round.rating,
                      match.round.par,
                      match.round.handicap_allowance_pct
                    ),
            });
          }
        }

        const allPlayers = Array.from(allPlayersMap.values());

        const combinedStrokes = buildLowestBaselineStrokes(
          allPlayers.map((p) => ({
            id: p.id,
            handicap_index: p.handicap_index,
          })),
          holeStrokeInfo,
          match.round.slope,
          match.round.rating,
          match.round.par,
          match.round.handicap_allowance_pct
        );

        const combinedScoresByHole: Record<number, Record<string, number>> = {};
        for (const row of (roundScores ?? []) as HoleScoreRow[]) {
          const holeKey = row.hole_number;
          if (!combinedScoresByHole[holeKey]) combinedScoresByHole[holeKey] = {};
          combinedScoresByHole[holeKey][row.player_id] = row.gross_score;
        }

        const combined = calculateFoursomeSumResult(
          holes,
          combinedScoresByHole,
          combinedStrokes,
          allPlayers
        );

        matchResults = {
          ...matchResults,
          teamMatch: {
            ...matchResults.teamMatch,
            status: combined.status,
            markers: combined.markers,
          },
        };

        // Show the correct low-of-8 strokes for the players on this screen.
        for (const player of players) {
          if (combinedStrokes[player.id]) {
            strokesReceived[player.id] = combinedStrokes[player.id];
          }
        }
      }
    }
  }

  // Friday combined: from the SAME entered scores, also compute the
  // foursome-vs-foursome match. Sides are assigned by team_id (Foursome A vs
  // Foursome B), so the Nassau slotting is ignored for this pass; baseline is
  // low-of-8. The Nassau result (low-of-4) was computed separately above.
  if (match.round.round_format === "friday_combined") {
    const { data: teamRows } = await db
      .from("teams")
      .select("id, name")
      .eq("event_id", match.round.event_id)
      .order("name");

    const teamA = teamRows?.[0] ?? null;
    const teamB = teamRows?.[1] ?? null;

    const { data: roundMatches, error: roundMatchesError } = await db
      .from("round_matches")
      .select(
        `
          id,
          team_a1:team_a1_player_id ( id, name, handicap_index, team_id ),
          team_a2:team_a2_player_id ( id, name, handicap_index, team_id ),
          team_b1:team_b1_player_id ( id, name, handicap_index, team_id ),
          team_b2:team_b2_player_id ( id, name, handicap_index, team_id )
        `
      )
      .eq("round_id", match.round_id)
      .order("created_at");

    if (teamA && teamB && !roundMatchesError && roundMatches) {
      const roundMatchIds = roundMatches.map((m: any) => m.id);

      const { data: roundScores, error: roundScoresError } = await db
        .from("hole_scores")
        .select("match_id, player_id, hole_number, gross_score")
        .in("match_id", roundMatchIds);

      if (!roundScoresError) {
        type ComboPlayer = {
          id: string;
          name: string;
          handicap_index: number | null;
          team_id: string | null;
        };

        const playerMap = new Map<string, ComboPlayer>();
        for (const rm of roundMatches as any[]) {
          for (const p of [rm.team_a1, rm.team_a2, rm.team_b1, rm.team_b2]) {
            if (!p) continue;
            if (playerMap.has(p.id)) continue;
            playerMap.set(p.id, {
              id: p.id,
              name: p.name,
              handicap_index: p.handicap_index,
              team_id: p.team_id ?? null,
            });
          }
        }

        const comboPlayers = Array.from(playerMap.values());

        // Sides by team_id, NOT by slot.
        const enginePlayers: {
          id: string;
          name: string;
          side: "A" | "B";
          slot: "a1" | "a2" | "b1" | "b2";
        }[] = [];
        for (const p of comboPlayers) {
          const side: "A" | "B" | null =
            p.team_id === teamA.id
              ? "A"
              : p.team_id === teamB.id
              ? "B"
              : null;
          if (!side) continue;
          enginePlayers.push({
            id: p.id,
            name: p.name,
            side,
            slot: side === "A" ? "a1" : "b1",
          });
        }

        const combinedStrokes = buildLowestBaselineStrokes(
          comboPlayers.map((p) => ({
            id: p.id,
            handicap_index: p.handicap_index,
          })),
          holeStrokeInfo,
          match.round.slope,
          match.round.rating,
          match.round.par,
          match.round.handicap_allowance_pct
        );

        const combinedScoresByHole: Record<number, Record<string, number>> = {};
        for (const row of (roundScores ?? []) as HoleScoreRow[]) {
          const holeKey = row.hole_number;
          if (!combinedScoresByHole[holeKey]) combinedScoresByHole[holeKey] = {};
          combinedScoresByHole[holeKey][row.player_id] = row.gross_score;
        }

        const result = calculateFoursomeSumResult(
          holes,
          combinedScoresByHole,
          combinedStrokes,
          enginePlayers,
          teamA.name,
          teamB.name
        );

        foursome = { status: result.status, markers: result.markers };

        // Surface the low-of-8 strokes for the 4 players shown on this screen.
        const fsr: Record<string, Record<number, number>> = {};
        for (const player of players) {
          if (combinedStrokes[player.id]) {
            fsr[player.id] = combinedStrokes[player.id];
          }
        }
        foursomeStrokesReceived = fsr;
      }
    }
  }

  return NextResponse.json({
    match: {
      id: match.id,
      round_id: match.round_id,
      round_number: match.round.round_number,
      date: match.round.date,
      ghost_team: match.ghost_team,
      is_locked: match.is_locked,
      locked_at: match.locked_at,
      handicap_allowance_pct: match.round.handicap_allowance_pct,
      round_format: match.round.round_format ?? "standard",
      show_singles: (match.round.round_format ?? "standard") === "standard",
      team_status: matchResults.teamMatch.status,
      singles1_status: matchResults.singles1.status,
      singles2_status: matchResults.singles2.status,
      team_markers: matchResults.teamMatch.markers,
      singles1_markers: matchResults.singles1.markers,
      singles2_markers: matchResults.singles2.markers,
      nassau,
      foursome,
      course: {
        id: courseLookup.course.id,
        name: match.round.course_name,
        tees: match.round.tees_name,
        slope: match.round.slope,
        rating: match.round.rating,
        par: match.round.par,
      },
    },
    players,
    course_handicaps: courseHandicaps,
    holes,
    scores: scoresByHole,
    strokes_received: strokesReceived,
    foursome_strokes_received: foursomeStrokesReceived,
  });
}