import {
  deleteInstagramAccountData,
  getInstagramConfig,
  parseSignedRequest,
} from "@poynt/on-poynt-api/lib/social";

/**
 * Felles for de to kallene Meta gjør til oss når en kontoeier fjerner appen
 * (deauthorize) eller ber om sletting (data deletion): begge kommer som et
 * skjema-POST med `signed_request`, signert med app-hemmeligheten. Vi sletter
 * kontoen, tokenet og alle innleggene vi har hentet for den.
 *
 * Returnerer Instagram-brukerens id når kallet var ekte, ellers `null`.
 */
export async function handleMetaRemoval(
  request: Request
): Promise<{ userId: string; removed: number } | null> {
  const config = getInstagramConfig();
  if (!config) return null;

  const form = await request.formData().catch(() => null);
  const signedRequest = form?.get("signed_request");
  if (typeof signedRequest !== "string") return null;

  const payload = parseSignedRequest(signedRequest, config.appSecret);
  if (!payload?.user_id) return null;

  const removed = await deleteInstagramAccountData(payload.user_id);
  console.log(
    `[sosiale-medier] Meta ba om fjerning — ${removed} kobling(er) slettet`
  );
  return { userId: payload.user_id, removed };
}
