import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";
import {
  allocateStrokesPerHole,
  calculatePlayingHandicap,
  type HoleStroke,
} from "@/lib/golf/handicap";
import { calculateMatchResults } from "@/lib/golf/match-engine";

type EventRow = {
  id: string;
  event_code: string;
};

type RoundFormat = "standard" | "team_only" | "team_only_3v3";

type RoundRow = {
  id: string;
  round_number: number;
  course_name: string;
  tees_name: string;
  slope: number;
  rating: number;
  par: number;
  handicap_allowance_pct: number;
  round_format: RoundFormat | null;
};

type MatchRow = {
  id: string;
  round_id: string;
  created_at: string | null;
  team_a1_player_id: string | null;
  team_a2_player_id: string | null;
  team_b1_player_id: string | null;
  team_b2_player_id: string | null;
};

type PlayerRow = {
  id: string;
  name: string;
  handicap_index: number | null;
  team_id: string | null;
};

type TeamRow = {
  id: string;
  name: string;
};

type CourseRow = {
  id: string;
  name: string;
  tees: string | null;
};

type HoleRow = {
  course_id: string;
  hole_number: number;
  par: number;
  stroke_index: number;
};

type HoleScoreRow = {
  match_id: string;
  player_id: string;
  hole_number: number;
  gross_score: number;
};

function fmtPoints(value: number | null) {
  if (value === null) return null;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function isDecided(result: { holesPlayed: number; status: string }, totalHoles: number) {
  return result.holesPlayed === totalHoles || result.status.includes(" wins ");
}

function awardPoints(
  result: { holesWonA: number; holesWonB: number; holesPlayed: number; status: string },
  totalHoles: number,
  pointsForMatch: number
) {
  if (!isDecided(result, totalHoles)) {
    return { a: null as number | null, b: null as number | null };
  }

  if (result.holesWonA > result.holesWonB) {
    return { a: pointsForMatch, b: 0 };
  }

  if (result.holesWonB > result.holesWonA) {
    return { a: 0, b: pointsForMatch };
  }

  return { a: pointsForMatch / 2, b: pointsForMatch / 2 };
}
function roundToNearestWhole(value: number) {
  return Math.round(value);
}
export async function GET(req: NextRequest) {
  const eventCode =
    req.nextUrl.searchParams.get("event_code")?.trim().toUpperCase() || "GOLF26";

  const db = supabaseServer();

  const { data: event, error: eventError } = await db
    .from("events")
    .select("id, event_code")
    .eq("event_code", eventCode)
    .single<EventRow>();

  if (eventError || !event) {
    return NextResponse.json(
      { error: eventError?.message ?? "Event not found" },
      { status: 404 }
    );
  }

  const [roundsRes, matchesRes, playersRes, teamsRes, coursesRes, holeScoresRes] =
    await Promise.all([
      db
        .from("rounds")
        .select(
          "id, round_number, course_name, tees_name, slope, rating, par, handicap_allowance_pct, round_format"
        )
        .eq("event_id", event.id)
        .order("round_number"),
      db
        .from("round_matches")
        .select(
          "id, round_id, created_at, team_a1_player_id, team_a2_player_id, team_b1_player_id, team_b2_player_id"
        )
        .order("created_at"),
      db
        .from("players")
        .select("id, name, handicap_index, team_id")
        .eq("event_id", event.id),
      db.from("teams").select("id, name").eq("event_id", event.id),
      db.from("courses").select("id, name, tees").eq("event_id", event.id),
      db
        .from("hole_scores")
        .select("match_id, player_id, hole_number, gross_score")
        .not("match_id", "is", null),
    ]);

  if (roundsRes.error || matchesRes.error || playersRes.error || teamsRes.error || coursesRes.error || holeScoresRes.error) {
    return NextResponse.json(
      {
        error:
          roundsRes.error?.message ||
          matchesRes.error?.message ||
          playersRes.error?.message ||
          teamsRes.error?.message ||
          coursesRes.error?.message ||
          holeScoresRes.error?.message ||
          "Failed to load leaderboard data",
      },
      { status: 500 }
    );
  }

  const rounds = (roundsRes.data ?? []) as RoundRow[];
  const matches = (matchesRes.data ?? []) as MatchRow[];
  const players = (playersRes.data ?? []) as PlayerRow[];
  const teams = (teamsRes.data ?? []) as TeamRow[];
  const courses = (coursesRes.data ?? []) as CourseRow[];
  const holeScores = (holeScoresRes.data ?? []) as HoleScoreRow[];

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const roundMap = new Map(rounds.map((r) => [r.id, r]));
  const courseByRound = new Map<string, CourseRow>();

  for (const round of rounds) {
    const course = courses.find(
      (c) => c.name === round.course_name && (c.tees ?? "") === (round.tees_name ?? "")
    );
    if (course) {
      courseByRound.set(round.id, course);
    }
  }

  const courseIds = Array.from(
    new Set(Array.from(courseByRound.values()).map((c) => c.id))
  );

  const holesRes = await db
    .from("course_holes")
    .select("course_id, hole_number, par, stroke_index")
    .in("course_id", courseIds)
    .order("hole_number");

  if (holesRes.error) {
    return NextResponse.json({ error: holesRes.error.message }, { status: 500 });
  }

  const courseHoles = (holesRes.data ?? []) as HoleRow[];
  const holesByCourse = new Map<string, HoleRow[]>();

  for (const hole of courseHoles) {
    if (!holesByCourse.has(hole.course_id)) holesByCourse.set(hole.course_id, []);
    holesByCourse.get(hole.course_id)!.push(hole);
  }

  const holeScoresByMatch = new Map<string, HoleScoreRow[]>();
  for (const hs of holeScores) {
    if (!holeScoresByMatch.has(hs.match_id)) holeScoresByMatch.set(hs.match_id, []);
    holeScoresByMatch.get(hs.match_id)!.push(hs);
  }

  // ---------- TEAM LEADERBOARD ----------
  const matchesByRound = new Map<string, MatchRow[]>();
  for (const match of matches) {
    if (!matchesByRound.has(match.round_id)) matchesByRound.set(match.round_id, []);
    matchesByRound.get(match.round_id)!.push(match);
  }

  for (const [roundId, list] of matchesByRound.entries()) {
    list.sort((a, b) => {
      const aTime = a.created_at ?? "";
      const bTime = b.created_at ?? "";
      return aTime.localeCompare(bTime);
    });
    matchesByRound.set(roundId, list);
  }
const roundParticipantMap = new Map<number, Set<string>>();

for (const round of rounds) {
  const matchesForRound = matchesByRound.get(round.id) ?? [];
  const participants = new Set<string>();

  for (const match of matchesForRound) {
    if (match.team_a1_player_id) participants.add(match.team_a1_player_id);
    if (match.team_a2_player_id) participants.add(match.team_a2_player_id);
    if (match.team_b1_player_id) participants.add(match.team_b1_player_id);
    if (match.team_b2_player_id) participants.add(match.team_b2_player_id);
  }

  roundParticipantMap.set(round.round_number, participants);
}
  const teamColumns: {
  key: string;
  label: string;
  roundNumber: number;
  matchNumber: number | null;
  matchId: string | null;
}[] = [];

for (const round of rounds) {
  const roundMatches = matchesByRound.get(round.id) ?? [];

  if (round.round_format === "team_only_3v3") {
    teamColumns.push({
      key: `R${round.round_number}`,
      label: `R${round.round_number} (Team 3v3)`,
      roundNumber: round.round_number,
      matchNumber: null,
      matchId: null,
    });
  } else {
    for (let matchNumber = 1; matchNumber <= 2; matchNumber++) {
      const match = roundMatches[matchNumber - 1] ?? null;

      teamColumns.push({
        key: `R${round.round_number}M${matchNumber}`,
        label: `R${round.round_number} M${matchNumber}`,
        roundNumber: round.round_number,
        matchNumber,
        matchId: match?.id ?? null,
      });
    }
  }
}

const teamRows: Record<
  string,
  { teamId: string; teamName: string; cells: Record<string, number | null>; total: number }
> = {};

for (const team of teams) {
  teamRows[team.id] = {
    teamId: team.id,
    teamName: team.name,
    cells: {},
    total: 0,
  };
}

for (const round of rounds) {
  const roundMatches = matchesByRound.get(round.id) ?? [];

  const course = courseByRound.get(round.id);
  const holes = course ? holesByCourse.get(course.id) ?? [] : [];
  const holeStrokeInfo: HoleStroke[] = holes.map((h) => ({
    hole_number: h.hole_number,
    stroke_index: h.stroke_index,
  }));

  // Special handling: 3v3 team-only round = one combined round result
  if (round.round_format === "team_only_3v3") {
    const key = `R${round.round_number}`;

    let teamAHolesWon = 0;
    let teamBHolesWon = 0;
    let validGroupCount = 0;

    let aTeamIdForRound: string | null = null;
    let bTeamIdForRound: string | null = null;

    roundMatches.forEach((match) => {
      const a1 = match.team_a1_player_id ? playerMap.get(match.team_a1_player_id) : null;
      const a2 = match.team_a2_player_id ? playerMap.get(match.team_a2_player_id) : null;
      const b1 = match.team_b1_player_id ? playerMap.get(match.team_b1_player_id) : null;
      const b2 = match.team_b2_player_id ? playerMap.get(match.team_b2_player_id) : null;

      if (holes.length === 0) return;

      const presentAPlayers = [a1, a2].filter((p): p is PlayerRow => Boolean(p));
      const presentBPlayers = [b1, b2].filter((p): p is PlayerRow => Boolean(p));

      if (presentAPlayers.length < 1 || presentBPlayers.length < 1) {
        return;
      }

      if (!aTeamIdForRound) aTeamIdForRound = presentAPlayers[0]?.team_id ?? null;
      if (!bTeamIdForRound) bTeamIdForRound = presentBPlayers[0]?.team_id ?? null;

      const matchPlayers = [
        ...(a1 ? [{ id: a1.id, name: a1.name, side: "A" as const, slot: "a1" as const }] : []),
        ...(a2 ? [{ id: a2.id, name: a2.name, side: "A" as const, slot: "a2" as const }] : []),
        ...(b1 ? [{ id: b1.id, name: b1.name, side: "B" as const, slot: "b1" as const }] : []),
        ...(b2 ? [{ id: b2.id, name: b2.name, side: "B" as const, slot: "b2" as const }] : []),
      ];

      const courseHandicaps: Record<string, number | null> = {};
      for (const p of [...presentAPlayers, ...presentBPlayers]) {
        courseHandicaps[p.id] =
          p.handicap_index === null
            ? null
            : calculatePlayingHandicap(
                p.handicap_index,
                round.slope,
                round.rating,
                round.par,
                round.handicap_allowance_pct
              );
      }

      const zeroStrokeMap = Object.fromEntries(
        holes.map((h) => [h.hole_number, 0])
      ) as Record<number, number>;

      const teamStrokesReceived: Record<string, Record<number, number>> = {};
      const validHandicaps = Object.values(courseHandicaps).filter(
        (v): v is number => v !== null
      );
      const lowestTeamHandicap =
        validHandicaps.length > 0 ? Math.min(...validHandicaps) : 0;

      for (const p of matchPlayers) {
        const ch = courseHandicaps[p.id];
        const strokes = ch === null ? 0 : Math.max(0, ch - lowestTeamHandicap);
        teamStrokesReceived[p.id] =
          strokes === 0 ? zeroStrokeMap : allocateStrokesPerHole(strokes, holeStrokeInfo);
      }

      const scoresByHole: Record<number, Record<string, number>> = {};
      for (const hs of holeScoresByMatch.get(match.id) ?? []) {
        if (!scoresByHole[hs.hole_number]) scoresByHole[hs.hole_number] = {};
        scoresByHole[hs.hole_number][hs.player_id] = hs.gross_score;
      }

      const results = calculateMatchResults(
        holes,
        scoresByHole,
        teamStrokesReceived,
        {},
        {},
        matchPlayers,
        "team_only_3v3"
      );

      if (results.teamMatch.holesPlayed > 0) {
        teamAHolesWon += results.teamMatch.holesWonA;
        teamBHolesWon += results.teamMatch.holesWonB;
        validGroupCount++;
      }
    });

    if (!aTeamIdForRound || !bTeamIdForRound || validGroupCount === 0) {
      if (aTeamIdForRound) teamRows[aTeamIdForRound].cells[key] = null;
      if (bTeamIdForRound) teamRows[bTeamIdForRound].cells[key] = null;
      continue;
    }

    let aPoints: number | null = null;
    let bPoints: number | null = null;

    if (teamAHolesWon > teamBHolesWon) {
      aPoints = 2;
      bPoints = 0;
    } else if (teamBHolesWon > teamAHolesWon) {
      aPoints = 0;
      bPoints = 2;
    } else {
      aPoints = 1;
      bPoints = 1;
    }

    teamRows[aTeamIdForRound].cells[key] = aPoints;
    teamRows[bTeamIdForRound].cells[key] = bPoints;

    teamRows[aTeamIdForRound].total += aPoints;
    teamRows[bTeamIdForRound].total += bPoints;

    continue;
  }

  // Normal handling: standard + team_only rounds still score by match
  roundMatches.forEach((match, index) => {
    const key = `R${round.round_number}M${index + 1}`;

    const a1 = match.team_a1_player_id ? playerMap.get(match.team_a1_player_id) : null;
    const a2 = match.team_a2_player_id ? playerMap.get(match.team_a2_player_id) : null;
    const b1 = match.team_b1_player_id ? playerMap.get(match.team_b1_player_id) : null;
    const b2 = match.team_b2_player_id ? playerMap.get(match.team_b2_player_id) : null;

    if (holes.length === 0) {
      if (a1?.team_id) teamRows[a1.team_id].cells[key] = null;
      if (b1?.team_id) teamRows[b1.team_id].cells[key] = null;
      return;
    }

    const presentAPlayers = [a1, a2].filter((p): p is PlayerRow => Boolean(p));
    const presentBPlayers = [b1, b2].filter((p): p is PlayerRow => Boolean(p));

    if (round.round_format === "standard") {
      if (presentAPlayers.length < 2 || presentBPlayers.length < 2) {
        if (a1?.team_id) teamRows[a1.team_id].cells[key] = null;
        if (b1?.team_id) teamRows[b1.team_id].cells[key] = null;
        return;
      }
    } else {
      if (presentAPlayers.length < 1 || presentBPlayers.length < 1) {
        if (a1?.team_id) teamRows[a1.team_id].cells[key] = null;
        if (b1?.team_id) teamRows[b1.team_id].cells[key] = null;
        return;
      }
    }

    const matchPlayers = [
      ...(a1 ? [{ id: a1.id, name: a1.name, side: "A" as const, slot: "a1" as const }] : []),
      ...(a2 ? [{ id: a2.id, name: a2.name, side: "A" as const, slot: "a2" as const }] : []),
      ...(b1 ? [{ id: b1.id, name: b1.name, side: "B" as const, slot: "b1" as const }] : []),
      ...(b2 ? [{ id: b2.id, name: b2.name, side: "B" as const, slot: "b2" as const }] : []),
    ];

    const courseHandicaps: Record<string, number | null> = {};
    for (const p of [...presentAPlayers, ...presentBPlayers]) {
      courseHandicaps[p.id] =
        p.handicap_index === null
          ? null
          : calculatePlayingHandicap(
              p.handicap_index,
              round.slope,
              round.rating,
              round.par,
              round.handicap_allowance_pct
            );
    }

    const zeroStrokeMap = Object.fromEntries(
      holes.map((h) => [h.hole_number, 0])
    ) as Record<number, number>;

    const teamStrokesReceived: Record<string, Record<number, number>> = {};
    const validHandicaps = Object.values(courseHandicaps).filter(
      (v): v is number => v !== null
    );
    const lowestTeamHandicap =
      validHandicaps.length > 0 ? Math.min(...validHandicaps) : 0;

    for (const p of matchPlayers) {
      const ch = courseHandicaps[p.id];
      const strokes = ch === null ? 0 : Math.max(0, ch - lowestTeamHandicap);
      teamStrokesReceived[p.id] =
        strokes === 0 ? zeroStrokeMap : allocateStrokesPerHole(strokes, holeStrokeInfo);
    }

    const singles1StrokesReceived: Record<string, Record<number, number>> = {};
    if (a1 && b1) {
      const base = Math.min(courseHandicaps[a1.id] ?? 0, courseHandicaps[b1.id] ?? 0);
      for (const p of [a1, b1]) {
        const ch = courseHandicaps[p.id];
        const strokes = ch === null ? 0 : Math.max(0, ch - base);
        singles1StrokesReceived[p.id] =
          strokes === 0 ? zeroStrokeMap : allocateStrokesPerHole(strokes, holeStrokeInfo);
      }
    }

    const singles2StrokesReceived: Record<string, Record<number, number>> = {};
    if (a2 && b2) {
      const base = Math.min(courseHandicaps[a2.id] ?? 0, courseHandicaps[b2.id] ?? 0);
      for (const p of [a2, b2]) {
        const ch = courseHandicaps[p.id];
        const strokes = ch === null ? 0 : Math.max(0, ch - base);
        singles2StrokesReceived[p.id] =
          strokes === 0 ? zeroStrokeMap : allocateStrokesPerHole(strokes, holeStrokeInfo);
      }
    }

    const scoresByHole: Record<number, Record<string, number>> = {};
    for (const hs of holeScoresByMatch.get(match.id) ?? []) {
      if (!scoresByHole[hs.hole_number]) scoresByHole[hs.hole_number] = {};
      scoresByHole[hs.hole_number][hs.player_id] = hs.gross_score;
    }

    const results = calculateMatchResults(
      holes,
      scoresByHole,
      teamStrokesReceived,
      singles1StrokesReceived,
      singles2StrokesReceived,
      matchPlayers,
      (round.round_format ?? "standard") as RoundFormat
    );

    let aPoints: number | null = null;
    let bPoints: number | null = null;

    if (round.round_format === "standard") {
      const teamPoints = awardPoints(results.teamMatch, holes.length, 2);
      const singles1Points = awardPoints(results.singles1, holes.length, 1);
      const singles2Points = awardPoints(results.singles2, holes.length, 1);

      const aComplete =
        teamPoints.a !== null &&
        singles1Points.a !== null &&
        singles2Points.a !== null;

      const bComplete =
        teamPoints.b !== null &&
        singles1Points.b !== null &&
        singles2Points.b !== null;

      aPoints = aComplete
        ? (teamPoints.a ?? 0) + (singles1Points.a ?? 0) + (singles2Points.a ?? 0)
        : null;

      bPoints = bComplete
        ? (teamPoints.b ?? 0) + (singles1Points.b ?? 0) + (singles2Points.b ?? 0)
        : null;
    } else if (round.round_format === "team_only") {
      const teamPoints = awardPoints(results.teamMatch, holes.length, 4);
      aPoints = teamPoints.a;
      bPoints = teamPoints.b;
    } else {
      aPoints = null;
      bPoints = null;
    }

    const aTeamId = presentAPlayers[0]?.team_id;
    const bTeamId = presentBPlayers[0]?.team_id;

    if (!aTeamId || !bTeamId) {
      return;
    }

    teamRows[aTeamId].cells[key] = aPoints;
    teamRows[bTeamId].cells[key] = bPoints;

    if (aPoints !== null) teamRows[aTeamId].total += aPoints;
    if (bPoints !== null) teamRows[bTeamId].total += bPoints;
  });
}

  // ---------- INDIVIDUAL LEADERBOARD ----------
const matchToRound = new Map(matches.map((m) => [m.id, m.round_id]));
const roundPlayerScores: Record<string, Record<string, Record<number, number>>> = {};

for (const hs of holeScores) {
  const roundId = matchToRound.get(hs.match_id);
  if (!roundId) continue;

  if (!roundPlayerScores[roundId]) roundPlayerScores[roundId] = {};
  if (!roundPlayerScores[roundId][hs.player_id]) roundPlayerScores[roundId][hs.player_id] = {};
  roundPlayerScores[roundId][hs.player_id][hs.hole_number] = hs.gross_score;
}

const round1 = rounds.find((r) => r.round_number === 1) ?? null;
const round2 = rounds.find((r) => r.round_number === 2) ?? null;
const round3 = rounds.find((r) => r.round_number === 3) ?? null;

const round1Matches = round1 ? matchesByRound.get(round1.id) ?? [] : [];

const round1ParticipantIds = new Set<string>();
for (const match of round1Matches) {
  if (match.team_a1_player_id) round1ParticipantIds.add(match.team_a1_player_id);
  if (match.team_a2_player_id) round1ParticipantIds.add(match.team_a2_player_id);
  if (match.team_b1_player_id) round1ParticipantIds.add(match.team_b1_player_id);
  if (match.team_b2_player_id) round1ParticipantIds.add(match.team_b2_player_id);
}

function computeNetTotalForPlayerRound(player: PlayerRow, round: RoundRow | null): number | null {
  if (!round) return null;

  const course = courseByRound.get(round.id);
  const holes = course ? holesByCourse.get(course.id) ?? [] : [];
  const holeStrokeInfo: HoleStroke[] = holes.map((h) => ({
    hole_number: h.hole_number,
    stroke_index: h.stroke_index,
  }));

  const grossByHole = roundPlayerScores[round.id]?.[player.id] ?? {};
  const scoredHoleCount = Object.keys(grossByHole).length;

  if (holes.length === 0 || scoredHoleCount < 18) {
    return null;
  }

  const courseHcp =
    player.handicap_index === null
      ? null
      : calculatePlayingHandicap(
          player.handicap_index,
          round.slope,
          round.rating,
          round.par,
          round.handicap_allowance_pct
        );

  const strokeMap =
    courseHcp === null
      ? (Object.fromEntries(holes.map((h) => [h.hole_number, 0])) as Record<number, number>)
      : allocateStrokesPerHole(courseHcp, holeStrokeInfo);

  let netTotal = 0;
  for (const hole of holes) {
    const gross = grossByHole[hole.hole_number];
    if (gross == null) continue;
    netTotal += gross - (strokeMap[hole.hole_number] ?? 0);
  }

  return netTotal;
}

// Compute Round 1 field average from players who actually played Round 1 and completed it
const round1PlayedNetTotals = players
  .filter((player) => round1ParticipantIds.has(player.id))
  .map((player) => computeNetTotalForPlayerRound(player, round1))
  .filter((v): v is number => v !== null);

const round1FieldAverage =
  round1PlayedNetTotals.length > 0
    ? roundToNearestWhole(
        round1PlayedNetTotals.reduce((a, b) => a + b, 0) / round1PlayedNetTotals.length
      )
    : null;

const individualRows = players.map((player) => {
  const roundCells: Record<number, number | null> = {};

  for (const round of rounds) {
    roundCells[round.round_number] = computeNetTotalForPlayerRound(player, round);
  }

  const isMissingRound1Player = !round1ParticipantIds.has(player.id);

  if (isMissingRound1Player && round1) {
    const round2Net = computeNetTotalForPlayerRound(player, round2);
    const round3Net = computeNetTotalForPlayerRound(player, round3);

    if (round2Net !== null && round3Net !== null) {
      roundCells[1] = roundToNearestWhole((round2Net + round3Net) / 2);
    } else if (roundCells[1] === null && round1FieldAverage !== null) {
      roundCells[1] = round1FieldAverage;
    }
  }

  const completedScores = Object.values(roundCells).filter(
    (v): v is number => v !== null
  );
  const total =
    completedScores.length > 0 ? completedScores.reduce((a, b) => a + b, 0) : null;

  const playedRounds = rounds
  .filter((round) => roundParticipantMap.get(round.round_number)?.has(player.id))
  .map((round) => round.round_number);

return {
  playerId: player.id,
  playerName: player.name,
  roundCells,
  total,
  playedRounds,
};
});

individualRows.sort((a, b) => {
  if (a.total === null && b.total === null) return a.playerName.localeCompare(b.playerName);
  if (a.total === null) return 1;
  if (b.total === null) return -1;
  if (a.total !== b.total) return a.total - b.total;
  return a.playerName.localeCompare(b.playerName);
});

  return NextResponse.json({
    teamColumns,
    teamRows: Object.values(teamRows).map((row) => ({
      ...row,
      totalDisplay: fmtPoints(row.total),
    })),
    individualRounds: rounds.map((r) => r.round_number),
    individualRows: individualRows.map((row) => ({
      ...row,
      totalDisplay: row.total === null ? "—" : String(row.total),
    })),
  });
}