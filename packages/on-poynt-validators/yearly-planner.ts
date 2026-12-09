import { z } from "zod";

/**
 * Kanaler for publisering
 */
export const publishChannelTypes = [
  "linkedin",
  "instagram",
  "facebook",
  "tiktok",
  "youtube",
  "newsletter",
  "blog",
  "podcast",
] as const;

export const publishChannelLabels: Record<
  (typeof publishChannelTypes)[number],
  string
> = {
  linkedin: "LinkedIn",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  youtube: "YouTube",
  newsletter: "Nyhetsbrev",
  blog: "Blogg",
  podcast: "Podcast",
};

/**
 * Publiseringsfrekvens
 */
export const frequencyTypes = [
  "daily",
  "few-weekly",
  "weekly",
  "biweekly",
  "monthly",
] as const;

export const frequencyLabels: Record<(typeof frequencyTypes)[number], string> =
  {
    daily: "Daglig",
    "few-weekly": "2-3 ganger i uken",
    weekly: "Ukentlig",
    biweekly: "Annenhver uke",
    monthly: "Månedlig",
  };

/**
 * Målgruppe-type
 */
export const audienceTypes = ["b2b", "b2c", "both"] as const;

export const audienceLabels: Record<(typeof audienceTypes)[number], string> = {
  b2b: "Bedrifter (B2B)",
  b2c: "Forbrukere (B2C)",
  both: "Begge deler",
};

/**
 * Tone of voice
 */
export const contentToneTypes = [
  "professional",
  "casual",
  "inspiring",
  "educational",
] as const;

export const contentToneLabels: Record<
  (typeof contentToneTypes)[number],
  string
> = {
  professional: "Profesjonell og seriøs",
  casual: "Uformell og personlig",
  inspiring: "Inspirerende og motiverende",
  educational: "Lærerik og informativ",
};

/**
 * Zod schema for årshjul-forespørsel
 */
export const yearlyPlannerRequestSchema = z.object({
  // Obligatorisk
  industry: z
    .string()
    .min(1, "Beskriv hvilken bransje du jobber i")
    .max(200, "Maks 200 tegn"),
  channels: z.array(z.enum(publishChannelTypes)).min(1, "Velg minst én kanal"),
  frequency: z.enum(frequencyTypes, {
    error: "Velg publiseringsfrekvens",
  }),
  audience: z.enum(audienceTypes, {
    error: "Velg målgruppe",
  }),

  // Valgfritt
  tone: z.enum(contentToneTypes).optional(),
  importantDates: z
    .string()
    .max(500, "Maks 500 tegn")
    .optional()
    .or(z.literal("")),
  focusTopics: z
    .string()
    .max(500, "Maks 500 tegn")
    .optional()
    .or(z.literal("")),
});

export type YearlyPlannerRequest = z.infer<typeof yearlyPlannerRequestSchema>;

/**
 * Innholdsforslag for en måned
 */
export const monthContentSchema = z.object({
  month: z.number().min(1).max(12),
  // Året måneden ligger i. Årshjulet ruller 12 måneder fram, over årsskiftet,
  // så året hører til måneden — ikke bare planen. Mangler på planer laget før
  // 29.11.2026 (de dekket bare «resten av året»); da gjelder `plan.year`.
  year: z.number().optional(),
  monthName: z.string(),
  theme: z.string(),
  posts: z.array(
    z.object({
      week: z.number().min(1).max(5),
      channel: z.string(),
      idea: z.string(),
      type: z.string(), // "post", "story", "reel", "article", etc.
    })
  ),
  keyDates: z.array(
    z.object({
      date: z.string(),
      event: z.string(),
      contentIdea: z.string(),
    })
  ),
  tips: z.array(z.string()),
});

export type MonthContent = z.infer<typeof monthContentSchema>;

/**
 * Komplett årsplan
 */
export const yearlyPlanSchema = z.object({
  summary: z.string(),
  year: z.number(),
  months: z.array(monthContentSchema),
  overallTips: z.array(z.string()),
});

export type YearlyPlan = z.infer<typeof yearlyPlanSchema>;

/** Antall måneder et årshjul dekker (fra inneværende måned og framover). */
export const YEARLY_PLAN_MONTHS = 12;

type MonthLike = { month?: number | null; year?: number | null };
type PlanLike = {
  year?: number | null;
  months?: (MonthLike | null | undefined)[] | null;
};

/**
 * Året en måned i planen ligger i. Nye planer har `year` per måned; eldre
 * planer har bare `plan.year`.
 */
export function planMonthYear(
  month: MonthLike | null | undefined,
  plan: PlanLike | null | undefined,
  fallbackYear = new Date().getFullYear()
): number {
  return month?.year || plan?.year || fallbackYear;
}

/** Månedene et nytt årshjul skal dekke, fra og med måneden `start` ligger i. */
export function rollingPlanMonths(
  start: Date,
  count = YEARLY_PLAN_MONTHS
): { year: number; month: number }[] {
  const out: { year: number; month: number }[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
    out.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  return out;
}

const SHORT_MONTHS_NB = [
  "jan.",
  "feb.",
  "mars",
  "april",
  "mai",
  "juni",
  "juli",
  "aug.",
  "sep.",
  "okt.",
  "nov.",
  "des.",
];

/**
 * Perioden et årshjul dekker, til overskriften: «des. 2026 – nov. 2027», eller
 * bare «2026» når alt ligger i samme år (eldre planer).
 */
export function planPeriodLabel(
  plan: PlanLike | null | undefined
): string | null {
  const months = (plan?.months ?? []).filter(
    (m): m is MonthLike & { month: number } => Boolean(m?.month)
  );
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || !last) return plan?.year ? String(plan.year) : null;
  const firstYear = planMonthYear(first, plan);
  const lastYear = planMonthYear(last, plan);
  if (firstYear === lastYear) return String(firstYear);
  return `${SHORT_MONTHS_NB[first.month - 1]} ${firstYear} – ${SHORT_MONTHS_NB[last.month - 1]} ${lastYear}`;
}

/**
 * Skjema for det AI-en streamer (via `streamText` + `Output.object`). Alle
 * felter er påkrevd (årshjulet har ingen valgfrie felter), uten `.min/.max`-
 * refinements som OpenAIs strenge structured-output ikke alltid mapper.
 *
 * FELT-REKKEFØLGEN ER BEVISST: under streaming fylles UI-et inn topp→bunn
 * (oppsummering → måneder → generelle tips).
 */
const streamMonthContentSchema = z.object({
  month: z.number(),
  year: z.number(),
  monthName: z.string(),
  theme: z.string(),
  posts: z.array(
    z.object({
      week: z.number(),
      channel: z.string(),
      idea: z.string(),
      type: z.string(),
    })
  ),
  keyDates: z.array(
    z.object({
      date: z.string(),
      event: z.string(),
      contentIdea: z.string(),
    })
  ),
  tips: z.array(z.string()),
});

export const yearlyPlanStreamSchema = z.object({
  summary: z.string(),
  year: z.number(),
  months: z.array(streamMonthContentSchema),
  overallTips: z.array(z.string()),
});

export type YearlyPlanStream = z.infer<typeof yearlyPlanStreamSchema>;

/**
 * Response fra AI
 */
export const yearlyPlannerResponseSchema = z.object({
  success: z.boolean(),
  plan: yearlyPlanSchema.optional(),
  error: z.string().optional(),
});

export type YearlyPlannerResponse = z.infer<typeof yearlyPlannerResponseSchema>;
