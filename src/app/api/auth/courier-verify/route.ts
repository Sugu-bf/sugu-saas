import { NextResponse, type NextRequest } from "next/server";
import { applyAccountPreferencesOnLogin } from "@/lib/bff/locale";
import { apiBase, localeFromHeaders } from "@/lib/bff/upstream";
import { checkSameOrigin, forbiddenOrigin } from "@/lib/bff/same-origin";
import { COURIER_STATUS_PENDING_KYC, toSessionUser } from "@/lib/auth/session-user";
import { setSessionCookie } from "@/lib/bff/session";

// ============================================================
// POST /api/auth/courier-verify
// BFF → Laravel POST /v1/web-auth/courier/register/verify
//
// The code sent to the address at sign-up opens the courier's session. The
// token goes into the httpOnly session cookie and never to the browser, like
// every other sign-in route of the portal.
// ============================================================

const API_BASE = apiBase();

export async function POST(request: NextRequest) {
  if (!checkSameOrigin(request.method, request.headers).ok) return forbiddenOrigin();

  try {
    const body = (await request.json()) as { identifier?: unknown; code?: unknown };

    const laravelRes = await fetch(`${API_BASE}/web-auth/courier/register/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-Locale": localeFromHeaders(request.headers) },
      body: JSON.stringify({ identifier: body.identifier, code: body.code }),
    });

    if (!laravelRes.ok) return NextResponse.json({}, { status: laravelRes.status });

    const json = await laravelRes.json();
    const backendUser = json.data?.user;
    const token = json.data?.token;
    const courierId = json.data?.courier_id;
    const user = backendUser ? toSessionUser(backendUser) : null;
    if (
      json.success !== true || typeof token !== "string" || !token.trim() ||
      typeof courierId !== "string" || !courierId || courierId !== backendUser?.courier?.id ||
      user?.role !== "courier" || user.courier_status !== COURIER_STATUS_PENDING_KYC ||
      !user.delivery_partner_id || backendUser.email_verified !== true ||
      typeof body.identifier !== "string" || user.email.toLowerCase() !== body.identifier.trim().toLowerCase()
    ) {
      return NextResponse.json({}, { status: 502 });
    }

    const res = NextResponse.json({ data: { user, courier_id: courierId } });
    setSessionCookie(res, token, json.data.expires_at);
    await applyAccountPreferencesOnLogin(request, res, backendUser, token);
    return res;
  } catch {
    return NextResponse.json({}, { status: 502 });
  }
}
