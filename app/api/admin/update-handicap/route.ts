import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabaseServer } from "@/lib/supabaseServer";

async function requireAdmin() {
  const cookieStore = await cookies();
  return cookieStore.get("admin_ok")?.value === "true";
}

export async function POST(req: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Not authorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const playerId = String(body?.playerId ?? "");
  const handicapIndex =
    body?.handicapIndex === null || body?.handicapIndex === ""
      ? null
      : Number(body?.handicapIndex);

  if (!playerId) {
    return NextResponse.json({ error: "Missing playerId" }, { status: 400 });
  }

  if (handicapIndex !== null && Number.isNaN(handicapIndex)) {
    return NextResponse.json({ error: "Invalid handicapIndex" }, { status: 400 });
  }

  const db = supabaseServer();

  const { error } = await db
    .from("players")
    .update({ handicap_index: handicapIndex })
    .eq("id", playerId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}