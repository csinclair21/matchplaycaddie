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

  const { eventCode, roundNumber } = await req.json();

  if (!eventCode || !roundNumber) {
    return NextResponse.json(
      { error: "Missing eventCode or roundNumber" },
      { status: 400 }
    );
  }

  const { data: event, error: eventErr } = await supabase
    .from("events")
    .select("id")
    .eq("event_code", eventCode)
    .single();

  if (eventErr || !event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const { data: round, error: roundErr } = await supabase
    .from("rounds")
    .select("id")
    .eq("event_id", event.id)
    .eq("round_number", roundNumber)
    .single();

  if (roundErr || !round) {
    return NextResponse.json({ error: "Round not found" }, { status: 404 });
  }

  const { data: matches, error: matchesErr } = await supabase
    .from("round_matches")
    .select("id")
    .eq("round_id", round.id);

  if (matchesErr) {
    return NextResponse.json(
      { error: "Failed to load round matches" },
      { status: 500 }
    );
  }

  const matchIds = (matches ?? []).map((m) => m.id);

  if (matchIds.length === 0) {
    return NextResponse.json({
      success: true,
      deletedCount: 0,
      message: "No matches found for this round.",
    });
  }

  const { data: existingScores, error: countErr } = await supabase
    .from("hole_scores")
    .select("id")
    .in("match_id", matchIds);

  if (countErr) {
    return NextResponse.json(
      { error: "Failed to inspect existing scores" },
      { status: 500 }
    );
  }

  const deletedCount = existingScores?.length ?? 0;

  const { error: deleteErr } = await supabase
    .from("hole_scores")
    .delete()
    .in("match_id", matchIds);

  if (deleteErr) {
    return NextResponse.json(
      { error: "Failed to clear round scores" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    deletedCount,
  });
}