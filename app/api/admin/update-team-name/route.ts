import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

function getCookie(req: Request, name: string) {
  const cookie = req.headers.get("cookie") ?? "";
  const parts = cookie.split(";").map((p) => p.trim());
  const found = parts.find((p) => p.startsWith(name + "="));
  return found ? decodeURIComponent(found.split("=").slice(1).join("=")) : null;
}

function requireAdmin(req: Request) {
  return getCookie(req, "admin_ok") === "true";
}

export async function POST(req: Request) {
  try {
    if (!requireAdmin(req)) {
      return NextResponse.json({ error: "Not authorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const teamId = String(body?.teamId ?? "");
    const name = String(body?.name ?? "").trim();

    if (!teamId) {
      return NextResponse.json({ error: "Missing teamId" }, { status: 400 });
    }
    if (!name) {
      return NextResponse.json({ error: "Name cannot be blank" }, { status: 400 });
    }

    const db = supabaseServer();

    const { error } = await db.from("teams").update({ name }).eq("id", teamId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message ?? String(e) },
      { status: 500 }
    );
  }
}