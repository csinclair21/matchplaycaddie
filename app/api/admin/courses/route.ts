import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

function requireAdmin(req: NextRequest) {
  return req.cookies.get("admin_ok")?.value === "true";
}

// GET /api/admin/courses?event_code=GOLF26
export async function GET(req: NextRequest) {
  try {
    if (!requireAdmin(req)) {
      return NextResponse.json({ error: "Not authorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const eventCode = (url.searchParams.get("event_code") ?? "")
      .toUpperCase()
      .trim();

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
      .from("courses")
      .select("id, name, tees, total_yardage, course_rating, slope_rating, created_at")
      .eq("event_id", eventRow.id)
      .order("name");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, courses: data ?? [] });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? String(e) },
      { status: 500 }
    );
  }
}