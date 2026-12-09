/**
 * Feature-nøkler for On Poynt — én nøkkel per funksjon som kan skrus av/på i
 * admin (globalen «On Poynt-funksjoner»). Delt modul uten server-avhengigheter,
 * så både klientkomponenter (sidebar) og server (globalen, sidevaktene) kan
 * importere den.
 */
export const FEATURE_KEYS = [
  // Verktøy (kjernereisen)
  "kanalveileder",
  "markedsplan",
  "arshjul",
  // Verktøykassa
  "siNeiMedStil",
  "svarPaHenvendelser",
  "podcastTilInnhold",
  // Øvrige områder
  "fellesskap",
  "laering",
  "kurs",
  "minBedrift",
  "minStrategi",
  "sosialeMedier",
  "tilbakemelding",
] as const;

export type FeatureKey = (typeof FEATURE_KEYS)[number];

export type FeatureFlags = Record<FeatureKey, boolean>;

/**
 * Funksjoner som starter AVSKRUDD: de krever oppsett utenfor admin før de
 * virker (sosiale medier trenger en godkjent Meta-app), så de skal ikke dukke
 * opp hos medlemmene før noen bevisst skrur dem på.
 */
const OFF_BY_DEFAULT: ReadonlySet<FeatureKey> = new Set(["sosialeMedier"]);

/** Standardverdiene — brukes til globalen er lagret, og som defaultValue i admin. */
export const DEFAULT_FEATURE_FLAGS: FeatureFlags = Object.fromEntries(
  FEATURE_KEYS.map((key) => [key, !OFF_BY_DEFAULT.has(key)])
) as FeatureFlags;
