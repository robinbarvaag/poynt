import type { SocialPostInsights } from "@poynt/on-poynt-db/schema";

/** Det vi trenger av et innlegg for å regne på det. */
export interface PostStatsInput {
  likeCount: number | null;
  commentsCount: number | null;
  insights: SocialPostInsights | null;
  postedAt: Date | null;
}

/**
 * Engasjement for ett innlegg: hvor mange som GJORDE noe. Plattformens eget
 * tall (`totalInteractions`: likerklikk + kommentarer + lagringer + delinger)
 * brukes når vi har det; ellers summerer vi det vi faktisk vet. Skjulte
 * likerklikk teller som 0 — ikke som «ukjent», så sorteringen holder seg stabil.
 */
export function engagementOf(post: PostStatsInput): number {
  const total = post.insights?.totalInteractions;
  if (typeof total === "number") return total;
  return (
    (post.likeCount ?? 0) +
    (post.commentsCount ?? 0) +
    (post.insights?.saved ?? 0) +
    (post.insights?.shares ?? 0)
  );
}

/**
 * Engasjement i prosent av rekkevidden — det ærligste målet på om et innlegg
 * traff, fordi det ikke belønner innlegg som bare ble vist til mange.
 * `null` uten rekkevidde (krever innsikt fra plattformen).
 */
export function engagementRateOf(post: PostStatsInput): number | null {
  const reach = post.insights?.reach;
  if (!reach || reach <= 0) return null;
  return (engagementOf(post) / reach) * 100;
}

/** De `count` innleggene med mest engasjement, best først. */
export function topPosts<T extends PostStatsInput>(
  posts: T[],
  count: number
): T[] {
  return [...posts]
    .sort((a, b) => engagementOf(b) - engagementOf(a))
    .slice(0, count);
}

export interface PostSummary {
  postCount: number;
  /** Snitt engasjement per innlegg (avrundet). */
  averageEngagement: number;
  /** Snitt rekkevidde blant innleggene som har tallet; `null` hvis ingen har. */
  averageReach: number | null;
  /** Innlegg per uke i perioden innleggene dekker; `null` med færre enn 2. */
  postsPerWeek: number | null;
}

export function summarizePosts(posts: PostStatsInput[]): PostSummary {
  if (posts.length === 0) {
    return {
      postCount: 0,
      averageEngagement: 0,
      averageReach: null,
      postsPerWeek: null,
    };
  }

  const totalEngagement = posts.reduce((sum, p) => sum + engagementOf(p), 0);
  const reaches = posts
    .map((p) => p.insights?.reach)
    .filter((r): r is number => typeof r === "number");

  const times = posts
    .map((p) => p.postedAt?.getTime())
    .filter((t): t is number => typeof t === "number");
  let postsPerWeek: number | null = null;
  if (times.length >= 2) {
    const spanWeeks =
      (Math.max(...times) - Math.min(...times)) / (7 * 24 * 60 * 60 * 1000);
    // Under én uke gir «per uke» et oppblåst tall — da sier vi ingenting.
    postsPerWeek =
      spanWeeks >= 1 ? Math.round((times.length / spanWeeks) * 10) / 10 : null;
  }

  return {
    postCount: posts.length,
    averageEngagement: Math.round(totalEngagement / posts.length),
    averageReach:
      reaches.length > 0
        ? Math.round(reaches.reduce((a, b) => a + b, 0) / reaches.length)
        : null,
    postsPerWeek,
  };
}

/**
 * Kontekst til AI-verktøyene: innleggene som traff best, med teksten de
 * faktisk skrev. Gir modellen både stemmen (hvordan de skriver) og fasiten
 * (hva følgerne responderte på). Korte tekster, få innlegg — dette skal være
 * et hint i prompten, ikke en datadump.
 */
export function buildSocialContextBlock(
  posts: (PostStatsInput & { caption: string | null })[],
  { count = 5, maxCaptionLength = 280 } = {}
): string {
  const withText = posts.filter((p) => p.caption?.trim());
  if (withText.length === 0) return "";

  const lines = topPosts(withText, count).map((post) => {
    const caption = (post.caption ?? "").replace(/\s+/g, " ").trim();
    const short =
      caption.length > maxCaptionLength
        ? `${caption.slice(0, maxCaptionLength).trimEnd()}…`
        : caption;
    return `- (${engagementOf(post)} interaksjoner) «${short}»`;
  });

  return `\nInnlegg på Instagram som har truffet best hos følgerne (bruk som eksempel på stemme og hva som engasjerer — ikke kopier):\n${lines.join("\n")}\n`;
}
