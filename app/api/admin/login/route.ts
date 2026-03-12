import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const provided = String(body?.password ?? "");
  const expected = process.env.ADMIN_PASSWORD ?? "";

  if (!expected) {
    return NextResponse.json(
      { error: "ADMIN_PASSWORD is not set on the server." },
      { status: 500 }
    );
  }

  if (provided !== expected) {
    return NextResponse.json({ error: "Invalid password" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });

  // IMPORTANT: cookie that API routes can read
  res.cookies.set("admin_ok", "true", {
    httpOnly: true, // better + still works
    sameSite: "lax",
    path: "/",
  });

  return res;
}