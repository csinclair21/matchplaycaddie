import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

function requireAdmin(req: NextRequest) {
  return req.cookies.get("admin_ok")?.value === "true";
}

// POST /api/admin/create-course
// body: { eventCode, name, tees, totalYardage, courseRating, slopeRating }
export async function POST(req: NextRequest) {
  try {
    if (!requireAdmin(req)) {
      return NextResponse.json({ error: "Not authorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));

    const eventCode = String(body?.eventCode ?? "").toUpperCase().trim();
    const name = String(body?.name ?? "").trim();
    const tees = String(body?.tees ?? "").trim();

    const totalYardageRaw = body?.totalYardage;
    const courseRatingRaw = body?.courseRating;
    const slopeRatingRaw = body?.slopeRating;

    const total_yardage =
      totalYardageRaw === "" || totalYardageRaw === null || typeof totalYardageRaw === "undefined"
        ? null
        : Number(totalYardageRaw);

    const course_rating =
      courseRatingRaw === "" || courseRatingRaw === null || typeof courseRatingRaw === "undefined"
        ? null
        : Number(courseRatingRaw);

    const slope_rating =
      slopeRatingRaw === "" || slopeRatingRaw === null || typeof slopeRatingRaw === "undefined"
        ? null
        : Number(slopeRatingRaw);

    if (!eventCode) return NextResponse.json({ error: "Missing eventCode" }, { status: 400 });
    if (!name) return NextResponse.json({ error: "Course name is required" }, { status: 400 });

    const db = supabaseServer();

    const { data: eventRow, error: eventErr } = await db
      .from("events")
      .select("id")
      .eq("event_code", eventCode)
      .single();

    if (eventErr || !eventRow?.id) {
      return NextResponse.json({ error: eventErr?.message ?? "Event not found" }, { status: 400 });
    }

    const { data: course, error } = await db
      .from("courses")
      .insert({
        event_id: eventRow.id,
        name,
        tees: tees || null,
        total_yardage,
        course_rating,
        slope_rating,
      })
      .select("id, name, tees, total_yardage, course_rating, slope_rating, created_at")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true, course });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? String(e) }, { status: 500 });
  }
}