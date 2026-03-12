import { NextResponse } from "next/server";

export async function GET() {
  const val = String(process.env.ADMIN_PASSWORD ?? "");
  return NextResponse.json({
    hasPassword: Boolean(val),
    length: val.length,
    startsWith: val.slice(0, 3),
    endsWith: val.slice(-3),
  });
}
