import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: NextRequest) {
  if (req.cookies.get("admin_ok")?.value !== "true") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { eventCode, roundNumber } = await req.json();

  if (!eventCode || !roundNumber) {
    return NextResponse.json(
      { error: "Missing eventCode or roundNumber" },
      { status: 400 }
    );
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // 1️⃣ Get event
  const { data: event, error: eventErr } = await supabase
    .from("events")
    .select("id")
    .eq("event_code", eventCode)
    .single();

  if (eventErr || !event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  // 2️⃣ Get teams
  const { data: teams, error: teamsErr } = await supabase
    .from("teams")
    .select("id, name")
    .eq("event_id", event.id);

  if (teamsErr || !teams) {
    return NextResponse.json({ error: "Failed to load teams" }, { status: 500 });
  }

  const teamA = teams.find(t => t.name === "Team A");
  const teamB = teams.find(t => t.name === "Team B");

  if (!teamA || !teamB) {
    return NextResponse.json(
      { error: "Team A / Team B not found" },
      { status: 500 }
    );
  }

  // 3️⃣ Get players
  const { data: players, error: playersErr } = await supabase
    .from("players")
    .select("id, team_id")
    .eq("event_id", event.id);

  if (playersErr || !players) {
    return NextResponse.json({ error: "Failed to load players" }, { status: 500 });
  }

  const teamAPlayers = players.filter(p => p.team_id === teamA.id);
  const teamBPlayers = players.filter(p => p.team_id === teamB.id);

  // 4️⃣ Deterministic suggestion (simple & correct)
  const a1 = teamAPlayers[0]?.id ?? null;
  const a2 = teamAPlayers[1]?.id ?? null;
  const b1 = teamBPlayers[0]?.id ?? null;
  const b2 = teamBPlayers[1]?.id ?? null;

  // 5️⃣ Ghost logic (exactly as you specified)
  const totalPlayers = teamAPlayers.length + teamBPlayers.length;
  let ghostTeam: "A" | "B" | null = null;

  if (totalPlayers === 7) {
    ghostTeam = teamAPlayers.length < teamBPlayers.length ? "A" : "B";
  }

  return NextResponse.json({
    a1,
    a2,
    b1,
    b2,
    ghostTeam,
  });
}