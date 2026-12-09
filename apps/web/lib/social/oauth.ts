import { isFeatureEnabledUncached } from "@/lib/features/server";
import { getSessionWithMembership } from "@/lib/membership";
import { hasActiveAccess } from "@/lib/membership/has-active-access";

/** Siden medlemmet sendes tilbake til etter tilkobling. */
export const SOCIAL_PAGE = "/on-poynt/sosiale-medier";

/** Kortlevd, httpOnly cookie som binder svaret fra Instagram til den som spurte (CSRF). */
export const INSTAGRAM_STATE_COOKIE = "op_ig_state";

/**
 * Nettstedets rot-adresse. Redirect-adressen må stemme TEGN FOR TEGN med den
 * som er registrert hos Meta, så vi bruker den konfigurerte adressen når den
 * finnes, ikke hva forespørselen tilfeldigvis kom inn på (www/ikke-www,
 * forhåndsvisnings-domener).
 */
export function siteOrigin(request: Request): string {
  const configured =
    process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_URL || "";
  return (configured || new URL(request.url).origin).replace(/\/$/, "");
}

export function instagramRedirectUri(request: Request): string {
  return `${siteOrigin(request)}/on-poynt/api/social/instagram/callback`;
}

/** Tilbake til Sosiale medier-siden med en kort statuskode i adressen. */
export function socialPageUrl(
  request: Request,
  params: Record<string, string> = {}
): string {
  const url = new URL(SOCIAL_PAGE, siteOrigin(request));
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url.toString();
}

/**
 * Innlogget medlem med aktiv tilgang, og funksjonen skrudd på — samme krav som
 * selve siden. Returnerer bruker-id, eller `null` hvis noe mangler.
 */
export async function requireSocialMember(
  request: Request
): Promise<string | null> {
  const session = await getSessionWithMembership(request);
  if (!session || !hasActiveAccess(session.membership)) return null;
  if (!(await isFeatureEnabledUncached("sosialeMedier"))) return null;
  return session.user.id;
}
