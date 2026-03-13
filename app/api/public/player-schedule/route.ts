import { NextRequest, NextResponse } from "next/server";
import {
  allocateStrokesPerHole,
  calculatePlayingHandicap,
  type HoleStroke,
} from "@/lib/golf/handicap";
import { createClient } from "@supabase/supabase-js";

type RoundRow = {
  id: string;
  round_number: number;
  date: string | null;
  course_name: string;
  tees_name: string;
  slope: number;
  rating: number;
  par: number;
  handicap_allowance_pct: number;
  round_format: string | null;
};

type MatchRow = {
  id: string;
  round_id: string;
  tee_time: string | null;
  team_a1_player_id: string | null;
  team_a2_player_id: string | null;
  team_b1_player_id: string | null;
  team_b2_player_id: string | null;
};

type PlayerRow = {
  id: string;
  name: string;
  handicap_index: number | null;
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
};

type HoleScoreRow = {
  player_id: string;
  hole_number: number;
  gross_score: number;
};

async function findCourseForRound(
  supabase: any,
  eventId: string,
  courseName: string,
  teesName: string
) {
  const exact = await supabase
    .from("courses")
    .select("id, name, tees")
    .eq("event_id", eventId)
    .eq("name", courseName)
    .eq("tees", teesName)
    .maybeSingle();

  if (exact.data) return exact.data as CourseRow;

  const fallback = await supabase
    .from("courses")
    .select("id, name, tees")
    .eq("event_id", eventId)
    .eq("name", courseName)
    .limit(1)
    .maybeSingle();

  return (fallback.data ?? null) as CourseRow | null;
}

export async function GET(req: NextRequest) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const eventCode = req.nextUrl.searchParams.get("event_code");
  const playerId = req.nextUrl.searchParams.get("player_id");

  if (!eventCode || !playerId) {
    return NextResponse.json(
      { error: "Missing event_code or player_id" },
      { status: 400 }
    );
  }

  const { data: event } = await supabase
    .from("events")
    .select("id")
    .eq("event_code", eventCode)
    .single();

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const { data: player } = await supabase
    .from("players")
    .select("id, name, handicap_index")
    .eq("id", playerId)
    .eq("event_id", event.id)
    .single<PlayerRow>();

  if (!player) {
    return NextResponse.json({ error: "Player not found" }, { status: 404 });
  }

  const { data: allPlayers } = await supabase
    .from("players")
    .select("id, name")
    .eq("event_id", event.id);

  const playerNameMap = new Map((allPlayers ?? []).map((p: any) => [p.id, p.name]));

  const { data: rounds } = await supabase
  .from("rounds")
  .select(
    "id, round_number, date, course_name, tees_name, slope, rating, par, handicap_allowance_pct, round_format"
  )
  .eq("event_id", event.id)
  .order("round_number");

  const { data: matches } = await supabase
    .from("round_matches")
    .select(
      "id, round_id, tee_time, team_a1_player_id, team_a2_player_id, team_b1_player_id, team_b2_player_id"
    )
    .order("created_at");

  const roundRows = (rounds ?? []) as RoundRow[];
  const matchRows = (matches ?? []) as MatchRow[];

  const matchesByRound = new Map<string, MatchRow[]>();
  for (const match of matchRows) {
    if (!matchesByRound.has(match.round_id)) matchesByRound.set(match.round_id, []);
    matchesByRound.get(match.round_id)!.push(match);
  }

  const scheduleRounds = [];

  for (const round of roundRows) {
    const roundMatches = matchesByRound.get(round.id) ?? [];
    const matchIndex = roundMatches.findIndex((m) =>
      [m.team_a1_player_id, m.team_a2_player_id, m.team_b1_player_id, m.team_b2_player_id].includes(player.id)
    );

    const course = await findCourseForRound(
      supabase,
      event.id,
      round.course_name,
      round.tees_name
    );

    const holesResult = course
      ? await supabase
          .from("course_holes")
          .select("hole_number, par, stroke_index")
          .eq("course_id", course.id)
          .order("hole_number")
      : { data: [], error: null };

    const holes = (holesResult.data ?? []) as HoleRow[];

    if (matchIndex === -1) {
            scheduleRounds.push({
        roundNumber: round.round_number,
        date: round.date,
        teeTime: null,
        courseName: round.course_name,
        teesName: round.tees_name,
        matchNumber: null,
        playing: false,
        teammates: [],
        opponents: [],
        individualOpponent: null,
        holes,
        grossByHole: {},
        netByHole: {},
      });
      continue;
    }

    const match = roundMatches[matchIndex];
    const matchNumber = matchIndex + 1;

    const onTeamA =
      match.team_a1_player_id === player.id || match.team_a2_player_id === player.id;

    const teammateIds = onTeamA
      ? [match.team_a1_player_id, match.team_a2_player_id].filter(
          (id) => id && id !== player.id
        )
      : [match.team_b1_player_id, match.team_b2_player_id].filter(
          (id) => id && id !== player.id
        );

    const opponentIds = onTeamA
      ? [match.team_b1_player_id, match.team_b2_player_id].filter(Boolean)
      : [match.team_a1_player_id, match.team_a2_player_id].filter(Boolean);

    const teammates = teammateIds.map((id) => playerNameMap.get(id as string)).filter(Boolean);
    const opponents = opponentIds.map((id) => playerNameMap.get(id as string)).filter(Boolean);

        let individualOpponent: string | null = null;

    if (round.round_format === "standard") {
      if (match.team_a1_player_id === player.id) {
        individualOpponent = match.team_b1_player_id
          ? playerNameMap.get(match.team_b1_player_id) ?? null
          : null;
      } else if (match.team_a2_player_id === player.id) {
        individualOpponent = match.team_b2_player_id
          ? playerNameMap.get(match.team_b2_player_id) ?? null
          : null;
      } else if (match.team_b1_player_id === player.id) {
        individualOpponent = match.team_a1_player_id
          ? playerNameMap.get(match.team_a1_player_id) ?? null
          : null;
      } else if (match.team_b2_player_id === player.id) {
        individualOpponent = match.team_a2_player_id
          ? playerNameMap.get(match.team_a2_player_id) ?? null
          : null;
      }
    } else if (round.round_format === "team_only" || round.round_format === "team_only_3v3") {
      individualOpponent = "Team-only format";
    }

    const { data: holeScores } = await supabase
      .from("hole_scores")
      .select("player_id, hole_number, gross_score")
      .eq("match_id", match.id)
      .eq("player_id", player.id)
      .order("hole_number");

    const grossByHole: Record<number, number | null> = {};
    for (const row of (holeScores ?? []) as HoleScoreRow[]) {
      grossByHole[row.hole_number] = row.gross_score;
    }

    const holeStrokeInfo: HoleStroke[] = holes.map((hole) => ({
      hole_number: hole.hole_number,
      stroke_index: hole.stroke_index,
    }));

    const playingHcp =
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
      playingHcp === null
        ? (Object.fromEntries(holes.map((h) => [h.hole_number, 0])) as Record<number, number>)
        : allocateStrokesPerHole(playingHcp, holeStrokeInfo);

    const netByHole: Record<number, number | null> = {};
    for (const hole of holes) {
      const gross = grossByHole[hole.hole_number];
      netByHole[hole.hole_number] =
        gross == null ? null : gross - (strokeMap[hole.hole_number] ?? 0);
    }

        scheduleRounds.push({
      roundNumber: round.round_number,
      date: round.date,
      teeTime: match.tee_time,
      courseName: round.course_name,
      teesName: round.tees_name,
      matchNumber,
      playing: true,
      teammates,
      opponents,
      individualOpponent,
      holes,
      grossByHole,
      netByHole,
    });
  }

  return NextResponse.json({
    playerName: player.name,
    rounds: scheduleRounds,
  });
}