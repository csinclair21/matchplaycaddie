import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

// Public lookup of an event's friendly name by event code, used by the landing
// page heading. Always returns 200 with { event_code, name } so the landing can
// fall back to the code if the name is missing — it never breaks the page.
export async function GET(req: NextRequest) {
  const eventCode = req.nextUrl.searchParams
    .get("event_code")
    ?.trim()
    .toUpperCase();

  if (!eventCode) {
    return NextResponse.json({ event_code: null, name: null });
  }

  const db = supabaseServer();

  const { data, error } = await db
    .from("events")
    .select("event_code, name")
    .eq("event_code", eventCode)
    .maybeSingle<{ event_code: string; name: string | null }>();

  if (error) {
    return NextResponse.json({ event_code: eventCode, name: null });
  }

  return NextResponse.json({
    event_code: eventCode,
    name: data?.name ?? null,
  });
}
