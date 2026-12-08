import { NextResponse, type NextRequest } from "next/server";
import { apiBase, clientAddressHeaders, localeFromHeaders } from "@/lib/bff/upstream";
import { errorsTranslator } from "@/lib/i18n/runtime";
import { checkSameOrigin, forbiddenOrigin } from "@/lib/bff/same-origin";

// ============================================================
// POST /api/auth/forgot-password
// BFF proxy → Laravel POST /v1/web-auth/forgot-password
// ============================================================

const API_BASE = apiBase();

/**
 * The same budget as the authenticated relay (/api/proxy): sending the code
 * can take longer than a read, and giving up first told the visitor the
 * service was down while the e-mail was on its way.
 */
const UPSTREAM_TIMEOUT_MS = 60_000;

export async function POST(request: NextRequest) {
  if (!checkSameOrigin(request.method, request.headers).ok) return forbiddenOrigin();

  try {
    const body = await request.json();

    const laravelRes = await fetch(`${API_BASE}/web-auth/forgot-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Locale": localeFromHeaders(request.headers),
        // Who is asking, for the limits Laravel keeps by address: without it
        // every visitor of the portal shares one allowance.
        ...clientAddressHeaders(request.headers),
      },
      body: JSON.stringify({ email: body.email }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    const json = await laravelRes.json();
    const retryAfter = laravelRes.headers.get("retry-after");

    return NextResponse.json(json, {
      status: laravelRes.status,
      headers: retryAfter ? { "Retry-After": retryAfter } : undefined,
    });
  } catch {
    // The cause (host, timeout) is not for the visitor.
    return NextResponse.json(
      { success: false, message: errorsTranslator(localeFromHeaders(request.headers))("failure.server") },
      { status: 502 },
    );
  }
}
