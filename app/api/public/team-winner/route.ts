import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function GET(req: NextRequest) {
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

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id, team_winner_team_id")
    .eq("event_code", eventCode)
    .single();

  if (eventError || !event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const { data: teams, error: teamsError } = await supabase
    .from("teams")
    .select("id, name")
    .eq("event_id", event.id);

  if (teamsError) {
    return NextResponse.json({ error: teamsError.message }, { status: 500 });
  }

  return NextResponse.json({
    teamWinnerTeamId: event.team_winner_team_id ?? null,
    teams: teams ?? [],
  });
}