import { NextResponse, type NextRequest } from "next/server";
import { apiBase, localeFromHeaders } from "@/lib/bff/upstream";
import { checkSameOrigin, forbiddenOrigin } from "@/lib/bff/same-origin";

// ============================================================
// POST /api/auth/lanabaga-register
// BFF → Laravel POST /v1/web-auth/lanabaga/register
//
// A new Lanabaga candidate: an ordinary SUGU account (no new user type) and
// a draft application. The answer is the same whether the account exists or
// not, and opens no session: the code sent to the address does
// (/api/auth/lanabaga-verify).
// ============================================================

const API_BASE = apiBase();

export async function POST(request: NextRequest) {
  if (!checkSameOrigin(request.method, request.headers).ok) return forbiddenOrigin();

  try {
    const body = await request.json();

    const laravelRes = await fetch(`${API_BASE}/web-auth/lanabaga/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-Locale": localeFromHeaders(request.headers) },
      body: JSON.stringify(body),
    });

    const json = await laravelRes.json();

    if (!laravelRes.ok) {
      return NextResponse.json(
        {
          message: json.message ?? "Erreur d'inscription.",
          errors: json.errors,
          code: json.error_code,
        },
        { status: laravelRes.status },
      );
    }

    // Nothing of an account here: no token, no profile, whatever the server sent.
    return NextResponse.json(
      {
        data: { email_verification_required: true, expires_in: Number(json.data?.expires_in) || null },
        message: typeof json.message === "string" ? json.message : null,
      },
      { status: 202 },
    );
  } catch {
    // The cause stays on the server: its text may name an internal address.
    return NextResponse.json({ message: "Erreur réseau." }, { status: 502 });
  }
}
