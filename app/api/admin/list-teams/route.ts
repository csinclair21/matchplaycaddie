import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

function getCookie(req: Request, name: string) {
  const cookie = req.headers.get("cookie") ?? "";
  const parts = cookie.split(";").map((p) => p.trim());
  const found = parts.find((p) => p.startsWith(name + "="));
  return found ? decodeURIComponent(found.split("=").slice(1).join("=")) : null;
}

function requireAdmin(req: Request) {
  return getCookie(req, "admin_ok") === "true";
}

export async function GET(req: Request) {
  try {
    if (!requireAdmin(req)) {
      return NextResponse.json({ error: "Not authorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const eventCode = (url.searchParams.get("event_code") ?? "").toUpperCase().trim();

    const db = supabaseServer();

    // If event_code exists, try event-specific teams first
    if (eventCode) {
      const { data: eventRow, error: eventErr } = await db
        .from("events")
        .select("id")
        .eq("event_code", eventCode)
        .single();

      if (!eventErr && eventRow?.id) {
        const { data: teamsByEvent, error: tErr } = await db
          .from("teams")
          .select("id, name, event_id")
          .eq("event_id", eventRow.id)
          .order("name");

        if (!tErr && (teamsByEvent?.length ?? 0) > 0) {
          return NextResponse.json({ ok: true, scope: "event", teams: teamsByEvent });
        }
      }
    }

    // Fallback: return all teams
    const { data: teams, error } = await db
      .from("teams")
      .select("id, name, event_id")
      .order("name");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, scope: "all", teams: teams ?? [] });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? String(e) },
      { status: 500 }
    );
  }
}