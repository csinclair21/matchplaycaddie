import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

type TeamRow = {
  id: string;
  name: string;
};

type PlayerRow = {
  id: string;
  name: string;
  handicap_index: number | null;
  team_id: string | null;
};

type RoundMatchRow = {
  round_id: string;
  team_a1_player_id: string | null;
  team_a2_player_id: string | null;
  team_b1_player_id: string | null;
  team_b2_player_id: string | null;
};

export async function GET(req: NextRequest) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const eventCode = req.nextUrl.searchParams.get("event_code");
  if (!eventCode) {
    return NextResponse.json({ error: "Missing event_code" }, { status: 400 });
  }

  const { data: event } = await supabase
    .from("events")
    .select("id")
    .eq("event_code", eventCode)
    .single();

  if (!event) {
    return NextResponse.json({ teams: [] });
  }

  const [{ data: teams, error: teamsError }, { data: players, error: playersError }, { data: matches, error: matchesError }] =
    await Promise.all([
      supabase
        .from("teams")
        .select("id, name")
        .eq("event_id", event.id)
        .order("name"),
      supabase
        .from("players")
        .select("id, name, handicap_index, team_id")
        .eq("event_id", event.id),
      supabase
        .from("round_matches")
        .select(
          "round_id, team_a1_player_id, team_a2_player_id, team_b1_player_id, team_b2_player_id"
        )
        .in(
          "round_id",
          (
            await supabase
              .from("rounds")
              .select("id")
              .eq("event_id", event.id)
          ).data?.map((r: any) => r.id) ?? []
        ),
    ]);

  if (teamsError || playersError || matchesError) {
    return NextResponse.json(
      {
        error:
          teamsError?.message ||
          playersError?.message ||
          matchesError?.message ||
          "Failed to load teams",
      },
      { status: 500 }
    );
  }

  const typedTeams = (teams ?? []) as TeamRow[];
  const typedPlayers = (players ?? []) as PlayerRow[];
  const typedMatches = (matches ?? []) as RoundMatchRow[];

  const roundsPlayedByPlayer = new Map<string, Set<string>>();

  for (const match of typedMatches) {
    const playerIds = [
      match.team_a1_player_id,
      match.team_a2_player_id,
      match.team_b1_player_id,
      match.team_b2_player_id,
    ].filter((id): id is string => Boolean(id));

    for (const playerId of playerIds) {
      if (!roundsPlayedByPlayer.has(playerId)) {
        roundsPlayedByPlayer.set(playerId, new Set<string>());
      }
      roundsPlayedByPlayer.get(playerId)!.add(match.round_id);
    }
  }

  const groupedTeams = typedTeams.map((team) => {
    const teamPlayers = typedPlayers
      .filter((player) => player.team_id === team.id)
      .map((player) => ({
        id: player.id,
        name: player.name,
        handicapIndex: player.handicap_index,
        roundsPlaying: roundsPlayedByPlayer.get(player.id)?.size ?? 0,
      }))
      .sort((a, b) => {
        const aHcp = a.handicapIndex ?? 999;
        const bHcp = b.handicapIndex ?? 999;
        if (aHcp !== bHcp) return aHcp - bHcp;
        return a.name.localeCompare(b.name);
      });

    return {
      id: team.id,
      name: team.name,
      players: teamPlayers,
    };
  });

  return NextResponse.json({ teams: groupedTeams });
}