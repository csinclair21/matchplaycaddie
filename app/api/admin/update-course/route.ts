import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

function requireAdmin(req: NextRequest) {
  return req.cookies.get("admin_ok")?.value === "true";
}

export async function POST(req: NextRequest) {
  try {
    if (!requireAdmin(req)) {
      return NextResponse.json({ error: "Not authorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const courseId = String(body?.courseId ?? "").trim();

    if (!courseId) {
      return NextResponse.json({ error: "Missing courseId" }, { status: 400 });
    }

    // Accept nulls (so you can clear fields)
    const payload = {
      name: body?.name == null ? undefined : String(body.name).trim(),
      tees: body?.tees == null ? null : String(body.tees).trim(),
      course_rating: body?.course_rating === "" || body?.course_rating == null ? null : Number(body.course_rating),
      slope_rating: body?.slope_rating === "" || body?.slope_rating == null ? null : Number(body.slope_rating),
      total_yardage: body?.total_yardage === "" || body?.total_yardage == null ? null : Number(body.total_yardage),
    };

    // Only update defined fields (name undefined means “don’t change”)
    const update: any = {};
    for (const [k, v] of Object.entries(payload)) {
      if (v !== undefined) update[k] = v;
    }

    const db = supabaseServer();
    const { error } = await db.from("courses").update(update).eq("id", courseId);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? String(e) }, { status: 500 });
  }
}