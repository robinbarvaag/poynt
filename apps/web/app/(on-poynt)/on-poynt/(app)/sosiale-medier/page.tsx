import { SocialMediaClient } from "@/components/on-poynt/social/social-media-client";
import { requireFeature } from "@/lib/features/server";

export const metadata = { title: "Sosiale medier" };

/**
 * Koble til sosiale kontoer og se innleggene med tall. Selve dataene hentes
 * på klienten (tRPC), så «Oppdater» og «Koble fra» slår gjennom uten omlasting.
 */
export default async function SocialMediaPage({
  searchParams,
}: {
  searchParams: Promise<{ koblet?: string; feil?: string }>;
}) {
  await requireFeature("sosialeMedier");
  const { koblet, feil } = await searchParams;

  return <SocialMediaClient connected={koblet} error={feil} />;
}

// Per-bruker-side bak innlogging: navigasjonen får blokkere på serveren.
export const instant = false;
