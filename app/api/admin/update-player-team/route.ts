import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

function requireAdmin(req: NextRequest) {
  return req.cookies.get("admin_ok")?.value === "true";
}

export async function POST(req: NextRequest) {
  if (!requireAdmin(req)) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const playerId = String(body?.playerId ?? "");
  const teamIdRaw = body?.teamId;

  const teamId =
    teamIdRaw === null || teamIdRaw === "" || typeof teamIdRaw === "undefined"
      ? null
      : String(teamIdRaw);

  if (!playerId) {
    return NextResponse.json({ error: "Missing playerId" }, { status: 400 });
  }

  const db = supabaseServer();
  const { error } = await db.from("players").update({ team_id: teamId }).eq("id", playerId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}