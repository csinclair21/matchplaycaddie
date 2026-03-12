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

  const eventCode =
    req.nextUrl.searchParams.get("event_code") ??
    req.nextUrl.searchParams.get("eventCode");

  if (!eventCode) {
    return NextResponse.json({ error: "Missing event code" }, { status: 400 });
  }

  const { data: event } = await supabase
    .from("events")
    .select("id")
    .eq("event_code", eventCode)
    .single();

  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const { data: rounds, error } = await supabase
    .from("rounds")
    .select(`
      id,
      round_number,
      date,
      course_name,
      tees_name,
      slope,
      rating,
      par,
      round_format,
      round_matches (
        id,
        team_a1_player_id,
        team_a2_player_id,
        team_b1_player_id,
        team_b2_player_id,
        ghost_team,
        tee_time
      )
    `)
    .eq("event_id", event.id)
    .order("round_number");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ rounds: rounds ?? [] });
}