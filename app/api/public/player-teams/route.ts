import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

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
    return NextResponse.json({ players: [] });
  }

  const { data: teams } = await supabase
    .from("teams")
    .select("id, name")
    .eq("event_id", event.id);

  const teamNameById = new Map((teams ?? []).map((t: any) => [t.id, t.name]));

  const { data: players, error } = await supabase
    .from("players")
    .select("id, name, team_id")
    .eq("event_id", event.id)
    .order("name");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    players: (players ?? []).map((p: any) => ({
      id: p.id,
      name: p.name,
      team_id: p.team_id,
      team_name: p.team_id ? teamNameById.get(p.team_id) ?? null : null,
    })),
  });
}