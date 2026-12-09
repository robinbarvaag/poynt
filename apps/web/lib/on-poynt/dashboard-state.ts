import type { FeatureFlags, FeatureKey } from "@/lib/features/keys";
import { createServerCaller } from "@/lib/on-poynt/trpc-server";
import type { BrandIdentity } from "@poynt/on-poynt-validators";
import type { JourneyStage, NextStepHeroProps, StageStatus } from "@poynt/ui";

export interface DashboardState {
  hero: NextStepHeroProps;
  stages: JourneyStage[];
  /** Alle (påskrudde) fasene er gjort — dashbordet går over i «rytme»-modus. */
  fullySetUp: boolean;
  /** Den visuelle merkevaren (for et lite glimt på dashbordet). */
  brandIdentity: BrandIdentity | null;
}

const PROFIL = "/on-poynt/bedrifter";
const KANALVEILEDER = "/on-poynt/verktoy/kanalveileder";
const MARKEDSPLAN = "/on-poynt/verktoy/markedsplan";
const ARSHJUL = "/on-poynt/verktoy/arsplanlegger";

type HeroAction = NonNullable<NextStepHeroProps["primary"]>;

/** Hvilket feature-flagg en lenke på dashbordet hører til. */
const FEATURE_BY_HREF: Record<string, FeatureKey> = {
  [PROFIL]: "minBedrift",
  [KANALVEILEDER]: "kanalveileder",
  [MARKEDSPLAN]: "markedsplan",
  [ARSHJUL]: "arshjul",
};

interface StageDef extends Omit<JourneyStage, "status" | "meta" | "step"> {
  /** Fasen (og alt som peker på den) forsvinner når funksjonen er skrudd av. */
  feature: FeatureKey;
  /** Status når fasen er gjort. */
  doneMeta: string;
  /** Hva NESTE fase venter på — vises som «Etter at …» på den. */
  unlocks: string;
  /** Heroen når dette er det aktive steget. */
  hero: NextStepHeroProps;
}

// Fast definisjon av reisen. Status fylles inn fra brukerens faktiske
// framdrift, og faser som er skrudd av i admin («On Poynt-funksjoner») faller
// ut — nummereringen følger det som faktisk vises.
const STAGE_DEFS: StageDef[] = [
  {
    feature: "minBedrift",
    surface: "mint",
    icon: "building-2",
    title: "Bli kjent",
    payoff: "Fortell oss om bedriften, så blir alt vi lager skreddersydd.",
    href: PROFIL,
    cta: "Fyll ut profilen",
    doneMeta: "Profilen er fylt ut",
    unlocks: "Etter at profilen er fylt",
    hero: {
      eyebrow: "Kom i gang",
      title: "La oss bli kjent med bedriften din",
      body: "Jo mer vi vet, jo skarpere blir verktøyene. Det tar et par minutter.",
      accent: "mint",
      primary: { label: "Fyll ut profilen", href: PROFIL, icon: "building-2" },
    },
  },
  {
    feature: "kanalveileder",
    surface: "cream",
    icon: "compass",
    title: "Finn kanalene",
    payoff: "Få de 3 kanalene som passer bedriften din best — og hvorfor.",
    href: KANALVEILEDER,
    cta: "Finn kanaler",
    doneMeta: "Kanalene er valgt",
    unlocks: "Etter at du har valgt kanaler",
    hero: {
      eyebrow: "Neste steg",
      title: "Finn kanalene som passer bedriften din",
      body: "Vi peker ut de 3 kanalene du bør satse på — og hvorfor. Da vet du hvor du skal være før du legger planen.",
      accent: "cream",
      primary: { label: "Finn kanaler", href: KANALVEILEDER, icon: "compass" },
    },
  },
  {
    feature: "markedsplan",
    surface: "saffron",
    icon: "bar-chart",
    title: "Lag markedsplanen",
    payoff: "Gjør kanalvalget om til en konkret plan du kan følge.",
    href: MARKEDSPLAN,
    cta: "Lag markedsplan",
    doneMeta: "Planen er klar",
    unlocks: "Etter at du har en plan",
    hero: {
      eyebrow: "Neste steg",
      title: "Gjør kanalene om til en plan",
      body: "Du vet hvilke kanaler som passer. Nå lager vi en konkret markedsplan som bygger på dem.",
      accent: "saffron",
      primary: {
        label: "Lag markedsplan",
        href: MARKEDSPLAN,
        icon: "bar-chart",
      },
      secondary: { label: "Se kanalene", href: KANALVEILEDER, icon: "compass" },
    },
  },
  {
    feature: "arshjul",
    surface: "salmon",
    icon: "calendar-days",
    title: "Planlegg året",
    payoff:
      "Sett innholdet i system: måned for måned, tilpasset sesongene dine.",
    href: ARSHJUL,
    cta: "Lag årshjul",
    doneMeta: "Årshjulet er laget",
    unlocks: "Etter at året er planlagt",
    hero: {
      eyebrow: "Neste steg",
      title: "Klar til å planlegge året",
      body: "Du har en plan. Nå setter vi innholdet i system med årshjulet.",
      accent: "salmon",
      primary: {
        label: "Åpne årshjulet",
        href: ARSHJUL,
        icon: "calendar-days",
      },
      secondary: { label: "Se planen", href: MARKEDSPLAN },
    },
  },
  {
    feature: "arshjul",
    surface: "primary",
    icon: "send",
    title: "Lag & del innhold",
    payoff: "Lag innlegg klare for hver kanal, i bedriftens stemme.",
    href: ARSHJUL,
    cta: "Lag innlegg",
    doneMeta: "Du lager innhold",
    unlocks: "",
    hero: {
      eyebrow: "Siste steg",
      title: "Nå lager vi innhold",
      body: "Årshjulet står klart. Lag det første innlegget — tilpasset hver kanal.",
      accent: "primary",
      primary: { label: "Lag innlegg", href: ARSHJUL, icon: "send" },
    },
  },
];

const HERO_DONE: NextStepHeroProps = {
  eyebrow: "Du er i gang",
  title: "Alt er på plass — nå holder vi rytmen",
  body: "Oppsettet er ferdig. Hold deg til ukerytmen, og se over planen hvert kvartal.",
  accent: "primary",
  primary: {
    label: "Se kommende innlegg",
    href: ARSHJUL,
    icon: "calendar-days",
  },
  secondary: { label: "Se planen", href: MARKEDSPLAN },
};

// Ingen av fasene er påskrudd (f.eks. et rent lærings-/fellesskapsmedlemskap).
const HERO_NO_JOURNEY: NextStepHeroProps = {
  eyebrow: "Velkommen",
  title: "Godt å se deg",
  body: "Her finner du det som er klart til bruk akkurat nå.",
  accent: "primary",
};

/** Fjerner knapper som peker på en funksjon som er skrudd av. */
function onlyEnabledActions(
  hero: NextStepHeroProps,
  features: FeatureFlags
): NextStepHeroProps {
  const enabled = (action?: HeroAction) => {
    if (!action) return undefined;
    const feature = FEATURE_BY_HREF[action.href];
    return !feature || features[feature] ? action : undefined;
  };
  const primary = enabled(hero.primary);
  const secondary = enabled(hero.secondary);
  // Mangler hovedknappen, rykker den sekundære opp.
  return {
    ...hero,
    primary: primary ?? secondary,
    secondary: primary ? secondary : undefined,
  };
}

/**
 * Leser brukerens faktiske framdrift (profil + lagrede verktøyresultater) og
 * avleder den tilstandsstyrte heroen + statusen på hver fase i reisen. Følger
 * feature-flaggene: en avskrudd funksjon er verken en fase eller en knapp.
 */
export async function getDashboardState(
  features: FeatureFlags
): Promise<DashboardState> {
  const trpc = await createServerCaller();

  const [profile, channels, plans, years, posts] = await Promise.all([
    trpc.workspaceProfile.get().catch(() => null),
    trpc.toolResult.list({ toolId: "channel-guide", limit: 1 }).catch(() => []),
    trpc.toolResult
      .list({ toolId: "marketing-plan", limit: 1 })
      .catch(() => []),
    trpc.toolResult
      .list({ toolId: "yearly-planner", limit: 1 })
      .catch(() => []),
    trpc.toolResult
      .list({ toolId: "generated-post", limit: 1 })
      .catch(() => []),
  ]);

  const profileComplete = Boolean(
    profile?.industryId &&
      profile?.audienceType &&
      profile?.mainGoal &&
      profile?.weeklyTime &&
      profile?.strengths
  );

  const doneByIndex = [
    profileComplete,
    channels.length > 0,
    plans.length > 0,
    years.length > 0,
    posts.length > 0,
  ];

  const enabled = STAGE_DEFS.map((def, i) => ({
    def,
    done: doneByIndex[i] ?? false,
  })).filter(({ def }) => features[def.feature]);

  const activeIndex = enabled.findIndex(({ done }) => !done); // -1 → alt gjort
  const fullySetUp = enabled.length > 0 && activeIndex === -1;

  const stages: JourneyStage[] = enabled.map(({ def, done }, i) => {
    const status: StageStatus = done
      ? "done"
      : i === activeIndex
        ? "active"
        : "upcoming";
    return {
      surface: def.surface,
      icon: def.icon,
      title: def.title,
      payoff: def.payoff,
      href: def.href,
      cta: def.cta,
      step: i + 1,
      status,
      meta: done ? def.doneMeta : (enabled[i - 1]?.def.unlocks ?? ""),
    };
  });

  const hero =
    enabled.length === 0
      ? HERO_NO_JOURNEY
      : onlyEnabledActions(
          fullySetUp
            ? {
                ...HERO_DONE,
                // Uten markedsplanen er det ingen plan å se over.
                body: features.markedsplan
                  ? HERO_DONE.body
                  : "Oppsettet er ferdig. Nå handler det om å holde det gående, litt hver uke.",
              }
            : (enabled[activeIndex]?.def.hero ?? HERO_DONE),
          features
        );

  return {
    hero,
    stages,
    fullySetUp,
    brandIdentity: (profile?.brandIdentity as BrandIdentity | null) ?? null,
  };
}
