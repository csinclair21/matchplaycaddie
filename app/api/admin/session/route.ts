import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const cookieHeader = req.headers.get("cookie") ?? "";
  const isAdmin = cookieHeader.includes("admin_ok=true");

  return NextResponse.json({ isAdmin });
}