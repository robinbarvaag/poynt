import { randomBytes } from "node:crypto";
import {
  INSTAGRAM_STATE_COOKIE,
  instagramRedirectUri,
  requireSocialMember,
  socialPageUrl,
} from "@/lib/social/oauth";
import {
  buildAuthorizeUrl,
  getInstagramConfig,
} from "@poynt/on-poynt-api/lib/social";
import { NextResponse } from "next/server";

/**
 * Starter tilkoblingen: sender medlemmet til Instagram for å godkjenne
 * lesetilgang. Svaret kommer tilbake til …/callback.
 */
export async function GET(request: Request) {
  const userId = await requireSocialMember(request);
  if (!userId) {
    return NextResponse.redirect(
      new URL("/on-poynt/oversikt", new URL(request.url).origin)
    );
  }

  const config = getInstagramConfig();
  if (!config) {
    return NextResponse.redirect(
      socialPageUrl(request, { feil: "ikke_satt_opp" })
    );
  }

  const state = randomBytes(24).toString("base64url");
  const response = NextResponse.redirect(
    buildAuthorizeUrl(config, instagramRedirectUri(request), state)
  );
  response.cookies.set(INSTAGRAM_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // Lax: cookien må følge med når Instagram sender nettleseren tilbake.
    sameSite: "lax",
    path: "/on-poynt/api/social/instagram",
    maxAge: 10 * 60,
  });
  return response;
}
