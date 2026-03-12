import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: NextRequest) {
  if (req.cookies.get("admin_ok")?.value !== "true") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { eventCode, roundNumber, matches } = await req.json();

  if (!eventCode || !roundNumber || !Array.isArray(matches)) {
    return NextResponse.json(
      { error: "Invalid payload" },
      { status: 400 }
    );
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // Find event
  const { data: event } = await supabase
    .from("events")
    .select("id")
    .eq("event_code", eventCode)
    .single();

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  // Find round
  const { data: round } = await supabase
    .from("rounds")
    .select("id")
    .eq("event_id", event.id)
    .eq("round_number", roundNumber)
    .single();

  if (!round) {
    return NextResponse.json({ error: "Round not found" }, { status: 404 });
  }

  // Delete existing matches for round
  await supabase
    .from("round_matches")
    .delete()
    .eq("round_id", round.id);

  // Insert new matches
  const rows = matches.map((m: any) => ({
    round_id: round.id,
    team_a1_player_id: m.a1 || null,
    team_a2_player_id: m.a2 || null,
    team_b1_player_id: m.b1 || null,
    team_b2_player_id: m.b2 || null,
    ghost_team: m.ghostTeam || null,
  }));

  const { error } = await supabase
    .from("round_matches")
    .insert(rows);

  if (error) {
    return NextResponse.json(
      { error: "Failed to save matches" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}