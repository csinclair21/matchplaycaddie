import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function requireAdmin(req: NextRequest) {
  return req.cookies.get("admin_ok")?.value === "true";
}

export async function POST(req: NextRequest) {
  if (!requireAdmin(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { courseId, holes } = body ?? {};

  if (!courseId || !Array.isArray(holes)) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  // Remove existing holes for this course
  const { error: deleteError } = await supabase
    .from("course_holes")
    .delete()
    .eq("course_id", courseId);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 });
  }

  // Insert new holes
  const { error: insertError } = await supabase
    .from("course_holes")
    .insert(
      holes.map((h) => ({
        course_id: courseId,
        hole_number: h.hole_number,
        par: h.par,
        yardage: h.yardage,
        stroke_index: h.stroke_index,
      }))
    );

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}