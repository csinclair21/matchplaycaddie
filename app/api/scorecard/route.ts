import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";
import {
  allocateStrokesPerHole,
  calculatePlayingHandicap,
  type HoleStroke,
} from "@/lib/golf/handicap";

type PlayerRow = {
  id: string;
  name: string;
  handicap_index: number | null;
};

type RoundRow = {
  id: string;
  round_number: number;
  event_id: string;
  course_name: string;
  tees_name: string;
  slope: number;
  rating: number;
  par: number;
  handicap_allowance_pct: number;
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

type MatchRow = {
  id: string;
  round_id: string;
  team_a1_player_id: string | null;
  team_a2_player_id: string | null;
  team_b1_player_id: string | null;
  team_b2_player_id: string | null;
};

type HoleScoreRow = {
  hole_number: number;
  gross_score: number;
};

export async function GET(req: NextRequest) {
  const playerId = req.nextUrl.searchParams.get("playerId")?.trim();
  const roundNumber = Number(req.nextUrl.searchParams.get("round"));

  if (!playerId) {
    return NextResponse.json({ error: "Missing playerId" }, { status: 400 });
  }

  if (!Number.isInteger(roundNumber) || roundNumber < 1 || roundNumber > 4) {
    return NextResponse.json({ error: "Invalid round" }, { status: 400 });
  }

  const db = supabaseServer();

  const { data: player, error: playerError } = await db
    .from("players")
    .select("id, name, handicap_index")
    .eq("id", playerId)
    .single<PlayerRow>();

  if (playerError || !player) {
    return NextResponse.json(
      { error: playerError?.message ?? "Player not found" },
      { status: 404 }
    );
  }

  const { data: matchesForPlayer, error: matchLookupError } = await db
    .from("round_matches")
    .select(
      "id, round_id, team_a1_player_id, team_a2_player_id, team_b1_player_id, team_b2_player_id"
    )
    .or(
      [
        `team_a1_player_id.eq.${playerId}`,
        `team_a2_player_id.eq.${playerId}`,
        `team_b1_player_id.eq.${playerId}`,
        `team_b2_player_id.eq.${playerId}`,
      ].join(",")
    );

  if (matchLookupError) {
    return NextResponse.json({ error: matchLookupError.message }, { status: 500 });
  }

  const candidateMatches = (matchesForPlayer ?? []) as MatchRow[];
  if (candidateMatches.length === 0) {
    return NextResponse.json({ error: "Player is not in any matches" }, { status: 404 });
  }

  const roundIds = Array.from(new Set(candidateMatches.map((m) => m.round_id)));

  const { data: rounds, error: roundsError } = await db
    .from("rounds")
    .select(
      "id, round_number, event_id, course_name, tees_name, slope, rating, par, handicap_allowance_pct"
    )
    .in("id", roundIds)
    .eq("round_number", roundNumber);

  if (roundsError) {
    return NextResponse.json({ error: roundsError.message }, { status: 500 });
  }

  const round = (rounds?.[0] ?? null) as RoundRow | null;
  if (!round) {
    return NextResponse.json(
      { error: "Round not found for this player" },
      { status: 404 }
    );
  }

  const match = candidateMatches.find((m) => m.round_id === round.id);
  if (!match) {
    return NextResponse.json(
      { error: "Match not found for this player in this round" },
      { status: 404 }
    );
  }

  const { data: course, error: courseError } = await db
    .from("courses")
    .select("id, name, tees")
    .eq("event_id", round.event_id)
    .eq("name", round.course_name)
    .eq("tees", round.tees_name)
    .maybeSingle<CourseRow>();

  if (courseError || !course) {
    return NextResponse.json(
      { error: courseError?.message ?? "Course not found" },
      { status: 404 }
    );
  }

  const [holesRes, scoresRes] = await Promise.all([
    db
      .from("course_holes")
      .select("hole_number, par, stroke_index")
      .eq("course_id", course.id)
      .order("hole_number"),
    db
      .from("hole_scores")
      .select("hole_number, gross_score")
      .eq("match_id", match.id)
      .eq("player_id", playerId)
      .order("hole_number"),
  ]);

  if (holesRes.error || scoresRes.error) {
    return NextResponse.json(
      { error: holesRes.error?.message || scoresRes.error?.message || "Failed to load scorecard" },
      { status: 500 }
    );
  }

  const holes = (holesRes.data ?? []) as HoleRow[];
  const scoreRows = (scoresRes.data ?? []) as HoleScoreRow[];

  const grossByHole = new Map<number, number>();
  for (const row of scoreRows) {
    grossByHole.set(row.hole_number, row.gross_score);
  }

  const courseHandicap =
    player.handicap_index === null
      ? null
      : calculatePlayingHandicap(
          player.handicap_index,
          round.slope,
          round.rating,
          round.par,
          round.handicap_allowance_pct
        );

  const holeStrokeInfo: HoleStroke[] = holes.map((h) => ({
    hole_number: h.hole_number,
    stroke_index: h.stroke_index,
  }));

  const strokeMap =
    courseHandicap === null
      ? (Object.fromEntries(holes.map((h) => [h.hole_number, 0])) as Record<number, number>)
      : allocateStrokesPerHole(courseHandicap, holeStrokeInfo);

  const rows = holes.map((hole) => {
    const gross = grossByHole.get(hole.hole_number) ?? null;
    const strokes = strokeMap[hole.hole_number] ?? 0;
    const net = gross === null ? null : gross - strokes;

    return {
      hole_number: hole.hole_number,
      par: hole.par,
      stroke_index: hole.stroke_index,
      gross,
      strokes,
      net,
    };
  });

  const front = rows.filter((r) => r.hole_number <= 9);
  const back = rows.filter((r) => r.hole_number >= 10);

  const sum = (arr: { gross: number | null; net: number | null; par: number }[], key: "gross" | "net" | "par") =>
    arr.reduce((acc, row) => acc + (row[key] ?? 0), 0);

  return NextResponse.json({
    player: {
      id: player.id,
      name: player.name,
      handicap_index: player.handicap_index,
      course_handicap: courseHandicap,
    },
    round: {
      id: round.id,
      round_number: round.round_number,
      course_name: round.course_name,
      tees_name: round.tees_name,
      slope: round.slope,
      rating: round.rating,
      par: round.par,
      handicap_allowance_pct: round.handicap_allowance_pct,
    },
    rows,
    totals: {
      front: {
        gross: sum(front, "gross"),
        net: sum(front, "net"),
        par: sum(front, "par"),
      },
      back: {
        gross: sum(back, "gross"),
        net: sum(back, "net"),
        par: sum(back, "par"),
      },
      total: {
        gross: sum(rows, "gross"),
        net: sum(rows, "net"),
        par: sum(rows, "par"),
      },
    },
  });
}