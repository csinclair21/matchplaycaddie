import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: NextRequest) {
  if (req.cookies.get("admin_ok")?.value !== "true") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { matchId } = await req.json();

  if (!matchId) {
    return NextResponse.json({ error: "Missing matchId" }, { status: 400 });
  }

  const { data: existingScores, error: inspectError } = await supabase
    .from("hole_scores")
    .select("match_id")
    .eq("match_id", matchId);

  if (inspectError) {
    return NextResponse.json(
      { error: "Failed to inspect match scores" },
      { status: 500 }
    );
  }

  const deletedCount = existingScores?.length ?? 0;

  const { error: deleteError } = await supabase
    .from("hole_scores")
    .delete()
    .eq("match_id", matchId);

  if (deleteError) {
    return NextResponse.json(
      { error: "Failed to reset match scores" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    deletedCount,
  });
}