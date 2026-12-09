import { timingSafeEqual } from "node:crypto";
import {
  INSTAGRAM_STATE_COOKIE,
  instagramRedirectUri,
  requireSocialMember,
  socialPageUrl,
} from "@/lib/social/oauth";
import {
  exchangeCodeForToken,
  getActiveWorkspaceId,
  getInstagramConfig,
  saveInstagramAccount,
  syncSocialAccount,
} from "@poynt/on-poynt-api/lib/social";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

// Kodebytte + første henting av innlegg (opptil ~130 kall mot Instagram).
export const maxDuration = 60;

function sameState(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Instagram sender medlemmet hit etter godkjenning (eller avslag). Vi bytter
 * engangskoden mot et token, lagrer kontoen på den aktive bedriften og henter
 * innleggene første gang.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const back = (params: Record<string, string>) => {
    const response = NextResponse.redirect(socialPageUrl(request, params));
    response.cookies.delete({
      name: INSTAGRAM_STATE_COOKIE,
      path: "/on-poynt/api/social/instagram",
    });
    return response;
  };

  const userId = await requireSocialMember(request);
  if (!userId) {
    return NextResponse.redirect(new URL("/on-poynt/oversikt", url.origin));
  }

  // Medlemmet trykket «Avbryt» hos Instagram.
  if (url.searchParams.get("error")) return back({ feil: "avbrutt" });

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const expected = (await cookies()).get(INSTAGRAM_STATE_COOKIE)?.value;
  if (!code || !state || !expected || !sameState(state, expected)) {
    return back({ feil: "ugyldig" });
  }

  const config = getInstagramConfig();
  if (!config) return back({ feil: "ikke_satt_opp" });

  let accountId: string;
  try {
    const token = await exchangeCodeForToken(
      config,
      instagramRedirectUri(request),
      code
    );
    const workspaceId = await getActiveWorkspaceId(userId);
    const account = await saveInstagramAccount({ workspaceId, userId, token });
    accountId = account.id;
  } catch (error) {
    console.error("[sosiale-medier] tilkobling feilet:", error);
    return back({ feil: "tilkobling" });
  }

  // Kontoen er koblet selv om første henting skulle feile — feilen står da på
  // kontoen, og medlemmet kan prøve «Oppdater» fra siden.
  await syncSocialAccount(accountId).catch(() => null);
  return back({ koblet: "instagram" });
}
