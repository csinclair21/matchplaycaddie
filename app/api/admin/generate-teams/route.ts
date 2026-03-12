import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabaseServer } from "@/lib/supabaseServer";

async function requireAdmin() {
  const cookieStore = await cookies();
  return cookieStore.get("admin_ok")?.value === "true";
}

type PlayerRow = {
  id: string;
  name: string;
  handicap_index: number | null;
  team_id: string | null;
};

type TeamRow = {
  id: string;
  name: string;
  event_id?: string | null;
};

export async function POST(req: Request) {
  try {
    if (!(await requireAdmin())) {
      return NextResponse.json({ error: "Not authorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const eventCode = String(body?.eventCode ?? "").toUpperCase().trim();

    if (!eventCode) {
      return NextResponse.json({ error: "Missing eventCode" }, { status: 400 });
    }

    const db = supabaseServer();

    // 1) Find event
    const { data: eventRow, error: eventErr } = await db
      .from("events")
      .select("id")
      .eq("event_code", eventCode)
      .single();

    if (eventErr || !eventRow?.id) {
      return NextResponse.json(
        { error: eventErr?.message ?? "Event not found" },
        { status: 400 }
      );
    }

    // 2) Load players for this event
    const { data: players, error: playersErr } = await db
      .from("players")
      .select("id, name, handicap_index, team_id")
      .eq("event_id", eventRow.id)
      .order("name");

    if (playersErr) {
      return NextResponse.json({ error: playersErr.message }, { status: 500 });
    }

    const playerRows = (players ?? []) as PlayerRow[];

    // Require handicaps (you can relax this later)
    const missing = playerRows.filter((p) => p.handicap_index === null);
    if (missing.length > 0) {
      return NextResponse.json(
        {
          error: `Missing handicap for: ${missing
            .map((p) => p.name)
            .slice(0, 5)
            .join(", ")}${missing.length > 5 ? "…" : ""}`,
        },
        { status: 400 }
      );
    }

    // 3) Load the 2 teams for this event
    // First try event_id filter (most common schema)
    let teams: TeamRow[] = [];
    {
      const { data: t1, error: t1Err } = await db
        .from("teams")
        .select("id, name, event_id")
        .eq("event_id", eventRow.id)
        .order("name");

      if (t1Err) {
        return NextResponse.json({ error: t1Err.message }, { status: 500 });
      }

      teams = ((t1 ?? []) as TeamRow[]).slice(0, 2);
    }

    // Fallback: if no event_id on teams table / nothing returned, just take first 2 teams
    if (teams.length < 2) {
      const { data: t2, error: t2Err } = await db
        .from("teams")
        .select("id, name, event_id")
        .order("name");

      if (t2Err) {
        return NextResponse.json({ error: t2Err.message }, { status: 500 });
      }

      teams = ((t2 ?? []) as TeamRow[]).slice(0, 2);
    }

    if (teams.length < 2) {
      return NextResponse.json(
        { error: "Need at least 2 teams in the teams table." },
        { status: 400 }
      );
    }

    // Choose Team A / Team B by name if possible, otherwise just first two
    const teamA =
      teams.find((t) => t.name.toLowerCase().includes("team a")) ?? teams[0];
    const teamB =
      teams.find((t) => t.name.toLowerCase().includes("team b")) ??
      teams.find((t) => t.id !== teamA.id) ??
      teams[1];

    // 4) Balanced assignment (greedy by handicap: bigger handicap = weaker)
    // Sort descending so the "biggest" handicaps get balanced early
    const sorted = [...playerRows].sort(
      (a, b) => Number(b.handicap_index) - Number(a.handicap_index)
    );

    let sumA = 0;
    let sumB = 0;

    const assignments: { playerId: string; teamId: string }[] = [];

    for (const p of sorted) {
      const h = Number(p.handicap_index ?? 0);
      if (sumA <= sumB) {
        assignments.push({ playerId: p.id, teamId: teamA.id });
        sumA += h;
      } else {
        assignments.push({ playerId: p.id, teamId: teamB.id });
        sumB += h;
      }
    }

    // 5) Persist updates (one-by-one; fine for small groups)
    for (const a of assignments) {
      const { error } = await db
        .from("players")
        .update({ team_id: a.teamId })
        .eq("id", a.playerId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }

    return NextResponse.json({
      ok: true,
      teamA: { id: teamA.id, name: teamA.name, totalHandicap: sumA },
      teamB: { id: teamB.id, name: teamB.name, totalHandicap: sumB },
      assignedCount: assignments.length,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? String(e) },
      { status: 500 }
    );
  }
}