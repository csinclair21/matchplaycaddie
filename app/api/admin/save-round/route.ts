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

  const {
    eventCode,
    roundNumber,
    roundFormat,
    date,
    courseName,
    teesName,
    slope,
    rating,
    par,
    matches,
  } = await req.json();

  if (!eventCode || !roundNumber || !matches || matches.length !== 2) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  if (!roundFormat || !["standard", "team_only", "team_only_3v3", "nassau", "foursome_sum2", "friday_combined"].includes(roundFormat)) {
    return NextResponse.json(
      { error: "Round must include a valid format." },
      { status: 400 }
    );
  }

  if (!courseName || !teesName || slope == null || rating == null || par == null) {
    return NextResponse.json(
      { error: "Round must include a valid course, tees, slope, rating, and par." },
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
    .upsert(
      {
        event_id: event.id,
        round_number: roundNumber,
        round_format: roundFormat,
        date: date || null,
        course_name: courseName,
        tees_name: teesName,
        slope,
        rating,
        par,
      },
      { onConflict: "event_id,round_number" }
    )
    .select("id")
    .single();

  if (roundErr || !round) {
    return NextResponse.json({ error: "Failed to save round" }, { status: 500 });
  }

  await supabase.from("round_matches").delete().eq("round_id", round.id);

  const inserts = matches.map((m: any) => ({
    round_id: round.id,
    team_a1_player_id: m.a1 || null,
    team_a2_player_id: m.a2 || null,
    team_b1_player_id: m.b1 || null,
    team_b2_player_id: m.b2 || null,
    ghost_team: m.ghostTeam || null,
    tee_time: m.teeTime || null,
  }));

  const { error: matchErr } = await supabase.from("round_matches").insert(inserts);

  if (matchErr) {
    return NextResponse.json(
      { error: "Failed to save matches" },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true });
}