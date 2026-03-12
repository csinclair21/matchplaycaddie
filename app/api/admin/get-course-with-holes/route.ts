import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function requireAdmin(req: NextRequest) {
  return req.cookies.get("admin_ok")?.value === "true";
}

export async function GET(req: NextRequest) {
  if (!requireAdmin(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const courseId = searchParams.get("courseId");

  if (!courseId) {
    return NextResponse.json({ error: "Missing courseId" }, { status: 400 });
  }

  const { data: course, error: courseError } = await supabase
    .from("courses")
    .select("id, name, course_rating, slope_rating")
    .eq("id", courseId)
    .single();

  if (courseError) {
    return NextResponse.json({ error: courseError.message }, { status: 500 });
  }

  const { data: holes, error: holesError } = await supabase
    .from("course_holes")
    .select("hole_number, par, stroke_index")
    .eq("course_id", courseId)
    .order("hole_number");

  if (holesError) {
    return NextResponse.json({ error: holesError.message }, { status: 500 });
  }

  return NextResponse.json({
    course,
    holes,
  });
}