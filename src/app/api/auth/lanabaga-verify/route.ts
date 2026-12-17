import { NextResponse, type NextRequest } from "next/server";
import { applyAccountPreferencesOnLogin } from "@/lib/bff/locale";
import { apiBase, localeFromHeaders } from "@/lib/bff/upstream";
import { checkSameOrigin, forbiddenOrigin } from "@/lib/bff/same-origin";
import { toSessionUser } from "@/lib/auth/session-user";
import { setSessionCookie } from "@/lib/bff/session";

// ============================================================
// POST /api/auth/lanabaga-verify
// BFF → Laravel POST /v1/web-auth/lanabaga/register/verify
//
// The code sent to the address at sign-up opens the candidate's session. The
// token goes into the httpOnly session cookie and never to the browser, like
// every other sign-in route of the portal.
// ============================================================

const API_BASE = apiBase();

export async function POST(request: NextRequest) {
  if (!checkSameOrigin(request.method, request.headers).ok) return forbiddenOrigin();

  try {
    const body = (await request.json()) as { identifier?: unknown; code?: unknown };

    const laravelRes = await fetch(`${API_BASE}/web-auth/lanabaga/register/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-Locale": localeFromHeaders(request.headers) },
      body: JSON.stringify({ identifier: body.identifier, code: body.code }),
    });

    const json = await laravelRes.json();

    if (!laravelRes.ok) {
      return NextResponse.json({ message: json.message ?? "Code invalide.", errors: json.errors }, { status: laravelRes.status });
    }

    const backendUser = json.data?.user;
    const token = json.data?.token;
    const user = backendUser ? toSessionUser(backendUser) : null;

    // The profile must carry the draft application: anything else is not this contract.
    if (!token || !user || (user.role !== "lanabaga" && !user.spaces?.includes("lanabaga"))) {
      return NextResponse.json({ message: "Réponse serveur invalide." }, { status: 502 });
    }

    const res = NextResponse.json({ data: { user }, message: json.message ?? "Compte créé." });
    setSessionCookie(res, token, json.data?.expires_at);
    // Langue, devise et fuseau du compte : rétablis sur ce navigateur.
    await applyAccountPreferencesOnLogin(request, res, backendUser, token);
    return res;
  } catch {
    return NextResponse.json({ message: "Erreur réseau." }, { status: 502 });
  }
}
