import { createHash } from "node:crypto";
import { handleMetaRemoval } from "@/lib/social/meta-callback";
import { siteOrigin } from "@/lib/social/oauth";
import { NextResponse } from "next/server";

/**
 * «Data deletion request URL» hos Meta: kalles når en kontoeier ber om at
 * dataene deres slettes. Vi sletter med en gang og svarer slik Meta krever —
 * en bekreftelseskode og en adresse der personen kan se status.
 */
export async function POST(request: Request) {
  const result = await handleMetaRemoval(request);
  if (!result) {
    return NextResponse.json({ error: "Ugyldig signatur" }, { status: 400 });
  }

  // Koden er avledet (ikke lagret): vi har ingenting igjen å slå opp på.
  const code = createHash("sha256")
    .update(`${result.userId}:${Date.now()}`)
    .digest("hex")
    .slice(0, 16);
  return NextResponse.json({
    url: `${siteOrigin(request)}/on-poynt/api/social/instagram/data-deletion?kode=${code}`,
    confirmation_code: code,
  });
}

/** Statussiden Meta lenker til. Slettingen skjer umiddelbart i POST over. */
export function GET() {
  return new NextResponse(
    "Dataene knyttet til Instagram-kontoen er slettet fra On Poynt. Spørsmål: se personvernerklæringen på poynt.no/personvern.",
    { headers: { "Content-Type": "text/plain; charset=utf-8" } }
  );
}
