import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, isAdminSessionValid } from "@/lib/admin-auth";
import { campusStorageMode, loadCampusSafeAsync, saveCampusDurable } from "@/lib/campus-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await loadCampusSafeAsync();
  if (!data) {
    return NextResponse.json(
      { ok: false, error: error ?? "Campus data unavailable.", code: "data_unavailable" },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.json(
    { ok: true, data, storage: campusStorageMode() },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ ok: false, message: "Cross-origin admin writes are not allowed." }, { status: 403 });
  const jar = await cookies();
  if (!isAdminSessionValid(jar.get(ADMIN_COOKIE)?.value)) return NextResponse.json({ ok: false, message: "Admin sign-in required." }, { status: 401 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Request body must be valid JSON." }, { status: 400 });
  }
  const payload =
    typeof body === "object" && body !== null && "data" in body ? (body as { data: unknown }).data : body;
  const result = await saveCampusDurable(payload);
  return NextResponse.json(result, { status: result.status, headers: { "Cache-Control": "no-store" } });
}
