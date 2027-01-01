import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, adminAuthConfigured, adminCookieOptions, createAdminSession, isAdminSessionValid, verifyAdminPassword } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const configured = adminAuthConfigured();
  const jar = await cookies();
  return NextResponse.json({ configured, authenticated: isAdminSessionValid(jar.get(ADMIN_COOKIE)?.value) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!adminAuthConfigured()) return NextResponse.json({ error: "Admin authentication is not configured. Set ADMIN_PASSWORD and a 32-character ADMIN_SESSION_SECRET." }, { status: 503 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const password = typeof body === "object" && body !== null && "password" in body ? (body as { password?: unknown }).password : null;
  if (typeof password !== "string" || password.length > 512) return NextResponse.json({ error: "Enter your admin password." }, { status: 400 });
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const remoteKey = forwarded || request.headers.get("x-real-ip") || "local";
  if (!verifyAdminPassword(password, remoteKey)) return NextResponse.json({ error: "Password is incorrect or sign-in is temporarily rate limited." }, { status: 401 });
  const session = createAdminSession();
  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(ADMIN_COOKIE, session.value, adminCookieOptions(session.maxAge));
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(ADMIN_COOKIE, "", adminCookieOptions(0));
  return response;
}
