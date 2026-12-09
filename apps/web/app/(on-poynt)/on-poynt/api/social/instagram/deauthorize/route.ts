import { handleMetaRemoval } from "@/lib/social/meta-callback";
import { NextResponse } from "next/server";

/**
 * «Deauthorize callback URL» hos Meta: kalles når en kontoeier fjerner appen
 * vår fra Instagram-innstillingene sine. Da skal vi slutte å bruke dataene —
 * vi sletter koblingen og innleggene. Ingen innlogging; kallet er signert.
 */
export async function POST(request: Request) {
  const result = await handleMetaRemoval(request);
  if (!result) {
    return NextResponse.json({ error: "Ugyldig signatur" }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
