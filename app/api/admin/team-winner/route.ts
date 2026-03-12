import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function isAdmin(req: NextRequest) {
  return req.cookies.get("admin_ok")?.value === "true";
}

export async function GET(req: NextRequest) {
  if (!isAdmin(req)) {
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
    .eq("event_id", event.id)
    .order("name");

  if (teamsError) {
    return NextResponse.json({ error: teamsError.message }, { status: 500 });
  }

  return NextResponse.json({
    teamWinnerTeamId: event.team_winner_team_id ?? null,
    teams: teams ?? [],
  });
}

export async function POST(req: NextRequest) {
  if (!isAdmin(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { eventCode, teamWinnerTeamId } = await req.json();

  if (!eventCode) {
    return NextResponse.json({ error: "Missing eventCode" }, { status: 400 });
  }

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id")
    .eq("event_code", eventCode)
    .single();

  if (eventError || !event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  if (teamWinnerTeamId) {
    const { data: team } = await supabase
      .from("teams")
      .select("id")
      .eq("id", teamWinnerTeamId)
      .eq("event_id", event.id)
      .single();

    if (!team) {
      return NextResponse.json(
        { error: "Selected team does not belong to this event" },
        { status: 400 }
      );
    }
  }

  const { error: updateError } = await supabase
    .from("events")
    .update({
      team_winner_team_id: teamWinnerTeamId || null,
    })
    .eq("id", event.id);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}