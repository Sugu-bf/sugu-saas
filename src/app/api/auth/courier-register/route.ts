import { NextResponse, type NextRequest } from "next/server";
import { apiBase, localeFromHeaders } from "@/lib/bff/upstream";
import { checkSameOrigin, forbiddenOrigin } from "@/lib/bff/same-origin";

const API_BASE = apiBase();

export async function POST(request: NextRequest) {
  if (!checkSameOrigin(request.method, request.headers).ok) return forbiddenOrigin();

  try {
    const body = await request.json();

    const laravelRes = await fetch(`${API_BASE}/web-auth/courier/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "X-Locale": localeFromHeaders(request.headers),
      },
      body: JSON.stringify(body),
    });

    const json = await laravelRes.json();

    if (!laravelRes.ok) {
      // Forward validation, never a backend exception or a stack trace.
      return NextResponse.json(
        laravelRes.status === 422 ? { message: json.message, errors: json.errors } : {},
        { status: laravelRes.status },
      );
    }

    // Never forward an account, an identifier or a token, even from a mismatched upstream.
    if (laravelRes.status !== 202 || json.data?.email_verification_required !== true) {
      return NextResponse.json({}, { status: 502 });
    }
    return NextResponse.json(
      { data: { email_verification_required: true, expires_in: Number(json.data.expires_in) || null } },
      { status: 202 },
    );
  } catch {
    return NextResponse.json({}, { status: 502 });
  }
}
