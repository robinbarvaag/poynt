import { db } from "@poynt/on-poynt-db";
import {
  type OnPoyntSocialAccount,
  type SocialPostInsights,
  onPoyntSocialAccount,
  onPoyntSocialPost,
} from "@poynt/on-poynt-db/schema";
import { and, eq, gte, notInArray, sql } from "drizzle-orm";
import {
  InstagramApiError,
  type InstagramMedia,
  type InstagramToken,
  fetchMediaInsights,
  fetchProfile,
  fetchRecentMedia,
  refreshToken,
} from "./instagram";
import { decryptToken, encryptToken } from "./token-crypto";

/** Hvor mange innlegg vi henter per konto. Nok til å se mønstre, lite nok til
 *  at synken blir ferdig på noen sekunder. */
const MAX_POSTS = 100;
/** Innsikt koster ett kall per innlegg — vi tar de nyeste. */
const MAX_INSIGHTS = 30;
const INSIGHTS_CONCURRENCY = 6;
/** Tokenet lever i 60 dager. Vi fornyer når under 50 gjenstår (Meta krever at
 *  det er minst 24 t gammelt), så et medlem som er innom av og til aldri
 *  trenger å koble til på nytt. */
const REFRESH_WHEN_LESS_THAN_MS = 50 * 24 * 60 * 60 * 1000;

/** Tokenet vi har lagret kan ikke brukes — medlemmet må logge inn hos plattformen igjen. */
class ReauthRequired extends Error {}

const REAUTH_MESSAGE =
  "Tilgangen til Instagram er utløpt eller trukket tilbake. Koble til på nytt.";

/**
 * Lagrer (eller oppdaterer) Instagram-kontoen på bedriften etter en vellykket
 * innlogging hos Instagram, og returnerer raden. Kobles samme konto til på
 * nytt, byttes bare tokenet — innleggene beholdes.
 */
export async function saveInstagramAccount(input: {
  workspaceId: string;
  userId: string;
  token: InstagramToken;
}): Promise<OnPoyntSocialAccount> {
  const values = {
    workspaceId: input.workspaceId,
    provider: "instagram" as const,
    providerAccountId: input.token.userId,
    accessToken: encryptToken(input.token.accessToken),
    tokenExpiresAt: input.token.expiresAt,
    status: "active" as const,
    lastError: null,
    connectedByUserId: input.userId,
  };
  const [account] = await db
    .insert(onPoyntSocialAccount)
    .values({ id: crypto.randomUUID(), ...values })
    .onConflictDoUpdate({
      target: [
        onPoyntSocialAccount.workspaceId,
        onPoyntSocialAccount.provider,
        onPoyntSocialAccount.providerAccountId,
      ],
      set: values,
    })
    .returning();
  if (!account) throw new Error("Kunne ikke lagre kontoen");
  return account;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (next < items.length) {
        const index = next++;
        const item = items[index];
        if (item !== undefined) results[index] = await fn(item);
      }
    }
  );
  await Promise.all(workers);
  return results;
}

/**
 * Henter de nyeste innleggene (+ innsikt) for én koblet konto og speiler dem
 * i databasen. Innlegg medlemmet har slettet hos Instagram, slettes også hos
 * oss. Kaster en norsk, visbar feilmelding hvis kontoen må kobles til på nytt.
 */
export async function syncSocialAccount(
  accountId: string
): Promise<{ postCount: number }> {
  const account = await db.query.onPoyntSocialAccount.findFirst({
    where: eq(onPoyntSocialAccount.id, accountId),
  });
  if (!account) throw new Error("Fant ikke kontoen");
  if (account.provider !== "instagram") {
    throw new Error(`Synk for ${account.provider} er ikke bygget ennå`);
  }

  try {
    let accessToken: string;
    try {
      accessToken = decryptToken(account.accessToken);
    } catch {
      // Lagret med en annen hemmelighet (f.eks. rad kopiert mellom miljøer).
      throw new ReauthRequired();
    }
    let tokenExpiresAt = account.tokenExpiresAt;

    if (
      tokenExpiresAt &&
      tokenExpiresAt.getTime() - Date.now() < REFRESH_WHEN_LESS_THAN_MS
    ) {
      // Best effort: feiler fornyelsen, prøver vi med det tokenet vi har.
      const refreshed = await refreshToken(accessToken).catch(() => null);
      if (refreshed) {
        accessToken = refreshed.accessToken;
        tokenExpiresAt = refreshed.expiresAt;
      }
    }

    const [profile, media] = await Promise.all([
      fetchProfile(accessToken),
      fetchRecentMedia(accessToken, MAX_POSTS),
    ]);

    const insights = await mapWithConcurrency(
      media.slice(0, MAX_INSIGHTS),
      INSIGHTS_CONCURRENCY,
      (item) => fetchMediaInsights(accessToken, item.id)
    );
    const insightsById = new Map<string, SocialPostInsights | null>();
    for (const [index, item] of media.slice(0, MAX_INSIGHTS).entries()) {
      insightsById.set(item.id, insights[index] ?? null);
    }

    await upsertPosts(account, media, insightsById);
    await removeDeletedPosts(account.id, media);

    await db
      .update(onPoyntSocialAccount)
      .set({
        accessToken: encryptToken(accessToken),
        tokenExpiresAt,
        username: profile.username,
        displayName: profile.name,
        profilePictureUrl: profile.profilePictureUrl,
        followersCount: profile.followersCount,
        status: "active",
        lastError: null,
        lastSyncedAt: new Date(),
      })
      .where(eq(onPoyntSocialAccount.id, account.id));

    return { postCount: media.length };
  } catch (error) {
    const needsReauth =
      error instanceof ReauthRequired ||
      (error instanceof InstagramApiError && error.needsReauth);
    let message = REAUTH_MESSAGE;
    if (!needsReauth) {
      if (error instanceof InstagramApiError) {
        message = `Instagram svarte med en feil: ${error.message}`;
      } else {
        console.error("[sosiale-medier] synk feilet:", error);
        message =
          "Kunne ikke hente innleggene akkurat nå. Prøv igjen litt senere.";
      }
    }

    await db
      .update(onPoyntSocialAccount)
      .set({
        status: needsReauth ? "needs_reauth" : account.status,
        lastError: message,
      })
      .where(eq(onPoyntSocialAccount.id, account.id));
    throw new Error(message);
  }
}

async function upsertPosts(
  account: OnPoyntSocialAccount,
  media: InstagramMedia[],
  insightsById: Map<string, SocialPostInsights | null>
): Promise<void> {
  if (media.length === 0) return;
  const now = new Date();

  await db
    .insert(onPoyntSocialPost)
    .values(
      media.map((item) => ({
        id: crypto.randomUUID(),
        accountId: account.id,
        workspaceId: account.workspaceId,
        provider: account.provider,
        providerPostId: item.id,
        caption: item.caption,
        mediaType: item.mediaType,
        mediaProductType: item.mediaProductType,
        mediaUrl: item.mediaUrl,
        thumbnailUrl: item.thumbnailUrl,
        permalink: item.permalink,
        postedAt: item.postedAt,
        likeCount: item.likeCount,
        commentsCount: item.commentsCount,
        insights: insightsById.get(item.id) ?? null,
        fetchedAt: now,
      }))
    )
    .onConflictDoUpdate({
      target: [onPoyntSocialPost.accountId, onPoyntSocialPost.providerPostId],
      set: {
        caption: sql`excluded.caption`,
        mediaType: sql`excluded.media_type`,
        mediaProductType: sql`excluded.media_product_type`,
        mediaUrl: sql`excluded.media_url`,
        thumbnailUrl: sql`excluded.thumbnail_url`,
        permalink: sql`excluded.permalink`,
        postedAt: sql`excluded.posted_at`,
        likeCount: sql`excluded.like_count`,
        commentsCount: sql`excluded.comments_count`,
        // Innsikt hentes bare for de nyeste — behold det vi har på eldre.
        insights: sql`coalesce(excluded.insights, ${onPoyntSocialPost.insights})`,
        fetchedAt: sql`excluded.fetched_at`,
      },
    });
}

/**
 * Fjerner innlegg som ikke lenger finnes hos Instagram. Vi kan bare vite det
 * for tidsrommet vi faktisk hentet: fikk vi færre enn maks, har vi hele
 * kontoen; ellers gjelder det bare innlegg nyere enn det eldste vi hentet.
 */
async function removeDeletedPosts(
  accountId: string,
  media: InstagramMedia[]
): Promise<void> {
  const ids = media.map((item) => item.id);
  const byAccount = eq(onPoyntSocialPost.accountId, accountId);

  if (ids.length === 0) {
    await db.delete(onPoyntSocialPost).where(byAccount);
    return;
  }
  if (media.length < MAX_POSTS) {
    await db
      .delete(onPoyntSocialPost)
      .where(and(byAccount, notInArray(onPoyntSocialPost.providerPostId, ids)));
    return;
  }

  const times = media
    .map((item) => item.postedAt?.getTime())
    .filter((t): t is number => typeof t === "number");
  if (times.length === 0) return;
  await db
    .delete(onPoyntSocialPost)
    .where(
      and(
        byAccount,
        gte(onPoyntSocialPost.postedAt, new Date(Math.min(...times))),
        notInArray(onPoyntSocialPost.providerPostId, ids)
      )
    );
}

/**
 * Sletter alt vi har lagret for en Instagram-konto, på tvers av bedrifter —
 * brukt når eieren fjerner appen hos Instagram eller ber Meta om sletting.
 * Innleggene følger med (cascade). Returnerer antall koblinger som ble fjernet.
 */
export async function deleteInstagramAccountData(
  providerAccountId: string
): Promise<number> {
  const removed = await db
    .delete(onPoyntSocialAccount)
    .where(
      and(
        eq(onPoyntSocialAccount.provider, "instagram"),
        eq(onPoyntSocialAccount.providerAccountId, providerAccountId)
      )
    )
    .returning({ id: onPoyntSocialAccount.id });
  return removed.length;
}
