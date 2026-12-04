import { NextResponse, type NextRequest } from "next/server";
import { applyAccountPreferencesOnLogin } from "@/lib/bff/locale";
import { apiBase, localeFromHeaders } from "@/lib/bff/upstream";
import { checkSameOrigin, forbiddenOrigin } from "@/lib/bff/same-origin";
import { toSessionUser } from "@/lib/auth/session-user";
import { setSessionCookie } from "@/lib/bff/session";

// ============================================================
// POST /api/auth/set-password
// BFF proxy → Laravel POST /v1/web-auth/set-password
// Sets the returned token as a cookie for auto-login.
// ============================================================

const API_BASE = apiBase();

export async function POST(request: NextRequest) {
  if (!checkSameOrigin(request.method, request.headers).ok) return forbiddenOrigin();

  try {
    const body = await request.json();

    const laravelRes = await fetch(`${API_BASE}/web-auth/set-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Locale": localeFromHeaders(request.headers),
      },
      body: JSON.stringify({
        email: body.email,
        token: body.token,
        password: body.password,
        password_confirmation: body.password_confirmation,
      }),
    });

    const json = await laravelRes.json();

    if (!laravelRes.ok) {
      return NextResponse.json(
        {
          success: false,
          message: json.message ?? "Erreur lors de la définition du mot de passe.",
          errors: json.errors,
        },
        { status: laravelRes.status },
      );
    }

    const backendUser = json.data?.user;
    const token = json.data?.token;

    if (!token || !backendUser) {
      return NextResponse.json(
        { success: false, message: "Réponse serveur invalide." },
        { status: 502 },
      );
    }

    // Same mapping as login: the first-access flow is not vendor-only by
    // contract, and an unsupported profile must not be signed in as a vendor.
    const user = toSessionUser(backendUser);

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Ce compte n'a pas accès à l'espace professionnel." },
        { status: 403 },
      );
    }

    const res = NextResponse.json({
      success: true,
      data: { user },
      message: json.message ?? "Mot de passe défini avec succès.",
    });

    // Set auth cookie for auto-login
    setSessionCookie(res, token, json.data?.expires_at);
    // Langue, devise et fuseau du compte : rétablis sur ce navigateur.
    await applyAccountPreferencesOnLogin(request, res, backendUser, token);

    return res;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erreur réseau.";
    return NextResponse.json({ success: false, message }, { status: 502 });
  }
}
