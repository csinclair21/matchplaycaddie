import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabaseServer } from "@/lib/supabaseServer";

async function requireAdmin() {
  const cookieStore = await cookies();
  return cookieStore.get("admin_ok")?.value === "true";
}

export async function GET(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const eventCode = (url.searchParams.get("event_code") ?? "").toUpperCase();

  if (!eventCode) {
    return NextResponse.json({ error: "Missing event_code" }, { status: 400 });
  }

  const db = supabaseServer();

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

  const { data, error } = await db
    .from("players")
    .select("id, name, handicap_index, team_id")
    .eq("event_id", eventRow.id)
    .order("name");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ players: data ?? [] });
}