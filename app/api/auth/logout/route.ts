import { NextResponse } from "next/server";
import { destroySession, getCurrentUser } from "@/lib/auth/session";

export async function POST(req: Request) {
  await destroySession();

  const contentType = req.headers.get("content-type") || "";
  const accept = req.headers.get("accept") || "";

  // If called from fetch JSON, return JSON
  if (contentType.includes("application/json") || accept.includes("application/json")) {
    return NextResponse.json({ success: true, message: "Logged out successfully" });
  }

  // If called from HTML form POST, redirect back to login
  const url = new URL(req.url);
  const loginUrl = new URL("/login", url.origin);
  return NextResponse.redirect(loginUrl, 303);
}

export async function GET(req: Request) {
  await destroySession();
  const url = new URL(req.url);
  return NextResponse.redirect(new URL("/login", url.origin), 303);
}
