import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

type MatchRow = {
  id: string;
  team_a1_player_id: string | null;
  team_a2_player_id: string | null;
  team_b1_player_id: string | null;
  team_b2_player_id: string | null;
  is_locked: boolean | null;
};

type HoleScoreRow = {
  player_id: string;
  gross_score: number;
};

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const matchId = String(body?.match_id ?? "").trim();
  const holeNumber = Number(body?.hole_number);
  const scores = body?.scores as Record<string, number | null>;

  if (!matchId) {
    return NextResponse.json({ error: "Missing match_id" }, { status: 400 });
  }

  if (!Number.isInteger(holeNumber) || holeNumber < 1 || holeNumber > 18) {
    return NextResponse.json(
      { error: "hole_number must be an integer between 1 and 18" },
      { status: 400 }
    );
  }

  if (!scores || typeof scores !== "object" || Array.isArray(scores)) {
    return NextResponse.json(
      { error: "scores must be an object keyed by player_id" },
      { status: 400 }
    );
  }

  const db = supabaseServer();

  const { data: match, error: matchError } = await db
    .from("round_matches")
    .select(
      `
        id,
        team_a1_player_id,
        team_a2_player_id,
        team_b1_player_id,
        team_b2_player_id,
        is_locked
      `
    )
    .eq("id", matchId)
    .maybeSingle<MatchRow>();

  if (matchError) {
    return NextResponse.json({ error: matchError.message }, { status: 500 });
  }

  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  if (match.is_locked) {
    return NextResponse.json({ error: "Match is locked" }, { status: 409 });
  }

  const validPlayerIds = new Set(
    [
      match.team_a1_player_id,
      match.team_a2_player_id,
      match.team_b1_player_id,
      match.team_b2_player_id,
    ].filter((playerId): playerId is string => Boolean(playerId))
  );

  const updates: {
    match_id: string;
    player_id: string;
    hole_number: number;
    gross_score: number;
  }[] = [];
  const deletions: string[] = [];

  for (const [playerIdRaw, scoreValue] of Object.entries(
    scores as Record<string, unknown>
  )) {
    const playerId = playerIdRaw.trim();

    if (!playerId) {
      return NextResponse.json(
        { error: "scores contains an empty player_id" },
        { status: 400 }
      );
    }

    if (!validPlayerIds.has(playerId)) {
      return NextResponse.json(
        { error: `Player ${playerId} is not part of this match` },
        { status: 400 }
      );
    }

    if (scoreValue === null) {
      deletions.push(playerId);
      continue;
    }

    if (
      typeof scoreValue !== "number" ||
      !Number.isInteger(scoreValue) ||
      scoreValue < 1 ||
      scoreValue > 20
    ) {
      return NextResponse.json(
        {
          error: `Score for player ${playerId} must be an integer between 1 and 20`,
        },
        { status: 400 }
      );
    }

    updates.push({
      match_id: matchId,
      player_id: playerId,
      hole_number: holeNumber,
      gross_score: scoreValue,
    });
  }

  if (deletions.length > 0) {
    const { error } = await db
      .from("hole_scores")
      .delete()
      .eq("match_id", matchId)
      .eq("hole_number", holeNumber)
      .in("player_id", deletions);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  if (updates.length > 0) {
    const { error } = await db.from("hole_scores").upsert(updates, {
      onConflict: "match_id,player_id,hole_number",
      ignoreDuplicates: false,
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  const { data: storedScores, error: storedScoresError } = await db
    .from("hole_scores")
    .select("player_id, gross_score")
    .eq("match_id", matchId)
    .eq("hole_number", holeNumber)
    .returns<HoleScoreRow[]>();

  if (storedScoresError) {
    return NextResponse.json(
      { error: storedScoresError.message },
      { status: 500 }
    );
  }

  const updatedScores = Object.fromEntries(
    Array.from(validPlayerIds).map((playerId) => [playerId, null])
  ) as Record<string, number | null>;

  for (const row of storedScores ?? []) {
    updatedScores[row.player_id] = row.gross_score;
  }

  return NextResponse.json({
    ok: true,
    match_id: matchId,
    hole_number: holeNumber,
    scores: updatedScores,
  });
}