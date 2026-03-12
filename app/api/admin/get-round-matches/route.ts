import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(req: NextRequest) {
  if (req.cookies.get("admin_ok")?.value !== "true") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { searchParams } = new URL(req.url);
  const eventCode = searchParams.get("event_code");
  const roundNumber = Number(
    searchParams.get("round_number") ?? searchParams.get("round")
  );

  if (!eventCode || !roundNumber) {
    return NextResponse.json({ error: "Missing params" }, { status: 400 });
  }

  const { data: event } = await supabase
    .from("events")
    .select("id")
    .eq("event_code", eventCode)
    .single();

  if (!event) {
    return NextResponse.json({ matches: [] });
  }

  const { data: round } = await supabase
    .from("rounds")
    .select("id")
    .eq("event_id", event.id)
    .eq("round_number", roundNumber)
    .single();

  if (!round) {
    return NextResponse.json({ matches: [] });
  }

  const { data: matches, error } = await supabase
    .from("round_matches")
    .select(`
  id,
  ghost_team,
  tee_time,
  is_locked,
  locked_at,
  team_a1_player_id,
  team_a2_player_id,
  team_b1_player_id,
  team_b2_player_id,
  team_a1:team_a1_player_id ( id, name ),
  team_a2:team_a2_player_id ( id, name ),
  team_b1:team_b1_player_id ( id, name ),
  team_b2:team_b2_player_id ( id, name )
`)
    .eq("round_id", round.id)
    .order("created_at");

  if (error) {
    console.error("get-round-matches error", error);
    return NextResponse.json({ matches: [] });
  }

  return NextResponse.json({ matches: matches ?? [] });
}