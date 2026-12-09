import type { FeatureKey } from "@/lib/features/keys";
import type { IconName } from "@poynt/ui/icons";

export type NavItem = {
  title: string;
  url: string;
  icon: IconName;
  requiresAi?: boolean;
  /** Feature-flagg (globalen «On Poynt-funksjoner») som styrer synlighet. */
  feature?: FeatureKey;
};

/** Øverst, alene (ikke et «verktøy»). */
export const homeNavItem: NavItem = {
  title: "Hjem",
  url: "/on-poynt/oversikt",
  icon: "home",
};

/** Medlemsfellesskapet — kanaler/grupper/DM på tvers av bedrifter. */
export const communityNavItem: NavItem = {
  title: "Fellesskap",
  url: "/on-poynt/fellesskap",
  icon: "users",
  feature: "fellesskap",
};

/**
 * Gruppe «Verktøy» — kjernereisen (tier-låst). Speiler den guidede reisen på
 * dashbordet: finn kanaler → lag plan → planlegg året.
 */
export const toolNavItems: NavItem[] = [
  {
    title: "Kanalveileder",
    url: "/on-poynt/verktoy/kanalveileder",
    icon: "compass",
    requiresAi: true,
    feature: "kanalveileder",
  },
  {
    title: "Markedsplan",
    url: "/on-poynt/verktoy/markedsplan",
    icon: "bar-chart",
    requiresAi: true,
    feature: "markedsplan",
  },
  {
    title: "Årshjul",
    url: "/on-poynt/verktoy/arsplanlegger",
    icon: "calendar-days",
    requiresAi: true,
    feature: "arshjul",
  },
];

/**
 * Gruppe «Verktøykassa» — hjelpe-verktøy utenom kjernereisen (tier-låst).
 * Samme skille som «Verktøykassa»-seksjonen på dashbordet.
 */
export const toolboxNavItems: NavItem[] = [
  {
    title: "Si nei med stil",
    url: "/on-poynt/verktoy/avslag-generator",
    icon: "message-square-off",
    requiresAi: true,
    feature: "siNeiMedStil",
  },
  {
    title: "Svar på henvendelser",
    url: "/on-poynt/verktoy/svar-pa-henvendelser",
    icon: "send",
    requiresAi: true,
    feature: "svarPaHenvendelser",
  },
  {
    title: "Podcast til innhold",
    url: "/on-poynt/verktoy/podcast-til-innhald",
    icon: "mic",
    requiresAi: true,
    feature: "podcastTilInnhold",
  },
];

/**
 * Gruppe «Læring» — alt mykt innhold (guider, kurs) samlet i én hub.
 * Detalj-rutene (/ressurser, /kurs) består; list-rutene redirecter hit.
 */
export const learnNavItems: NavItem[] = [
  {
    title: "Læring",
    url: "/on-poynt/laering",
    icon: "compass",
    feature: "laering",
  },
];

/**
 * Gruppe «Din bedrift» — alt som handler om bedriften din (ikke kontoen).
 * Abonnement bor i bruker-menyen nederst (NavUser), ikke her.
 */
export const businessNavItems: NavItem[] = [
  {
    title: "Min bedrift",
    url: "/on-poynt/bedrifter",
    icon: "building-2",
    feature: "minBedrift",
  },
  {
    title: "Min strategi",
    url: "/on-poynt/strategi",
    icon: "target",
    feature: "minStrategi",
  },
  {
    title: "Sosiale medier",
    url: "/on-poynt/sosiale-medier",
    icon: "share",
    feature: "sosialeMedier",
  },
];

/** Tilbakemelding / ønsker — lever litt for seg selv, nær bunnen av menyen. */
export const feedbackNavItem: NavItem = {
  title: "Tilbakemelding",
  url: "/on-poynt/tilbakemelding",
  icon: "message-square",
  feature: "tilbakemelding",
};

/** Abonnement/konto — lever i bruker-menyen (NavUser), ikke i hovedmenyen. */
export const accountMenuItem: NavItem = {
  title: "Abonnement",
  url: "/on-poynt/innstillinger/medlemskap",
  icon: "credit-card",
};

export const channelLinks: Record<string, string> = {
  LinkedIn: "https://linkedin.com",
  Instagram: "https://instagram.com",
  Facebook: "https://facebook.com",
  TikTok: "https://tiktok.com",
  YouTube: "https://youtube.com",
  "E-post/Nyhetsbrev": "#",
  Podcast: "#",
  Twitter: "https://twitter.com",
  X: "https://x.com",
  Blogg: "#",
};

/**
 * Prioritet vises som en dempet Badge (samme rolige uttrykk som match-nivå i
 * kanalveilederen) i stedet for hardkodede grønn/gul/slate-farger.
 */
export const priorityConfig: Record<
  "high" | "medium" | "low",
  { label: string; badge: "soft-primary" | "secondary" | "outline" }
> = {
  high: { label: "Høy prioritet", badge: "soft-primary" },
  medium: { label: "Medium prioritet", badge: "secondary" },
  low: { label: "Lav prioritet", badge: "outline" },
};
