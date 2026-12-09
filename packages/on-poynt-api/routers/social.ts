import { db } from "@poynt/on-poynt-db";
import {
  onPoyntSocialAccount,
  onPoyntSocialPost,
} from "@poynt/on-poynt-db/schema";
import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getActiveWorkspaceId } from "../lib/active-workspace";
import { getInstagramConfig } from "../lib/social/instagram";
import {
  engagementOf,
  engagementRateOf,
  summarizePosts,
} from "../lib/social/post-stats";
import { syncSocialAccount } from "../lib/social/sync";
import { memberProcedure, router } from "../trpc";

/** Ikke la «Oppdater»-knappen hamre på Instagram. */
const MIN_SYNC_INTERVAL_MS = 60 * 1000;

/** Kontoen slik klienten får se den — ALDRI med token. */
const accountColumns = {
  id: onPoyntSocialAccount.id,
  provider: onPoyntSocialAccount.provider,
  username: onPoyntSocialAccount.username,
  displayName: onPoyntSocialAccount.displayName,
  profilePictureUrl: onPoyntSocialAccount.profilePictureUrl,
  followersCount: onPoyntSocialAccount.followersCount,
  status: onPoyntSocialAccount.status,
  lastError: onPoyntSocialAccount.lastError,
  lastSyncedAt: onPoyntSocialAccount.lastSyncedAt,
};

async function requireAccount(userId: string, accountId: string) {
  const workspaceId = await getActiveWorkspaceId(userId);
  const account = await db.query.onPoyntSocialAccount.findFirst({
    where: and(
      eq(onPoyntSocialAccount.id, accountId),
      eq(onPoyntSocialAccount.workspaceId, workspaceId)
    ),
  });
  if (!account) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Fant ikke kontoen" });
  }
  return account;
}

/**
 * Sosiale medier — koblede kontoer og innleggene hentet fra dem. Alt er
 * scopet til det aktive arbeidsområdet. Selve tilkoblingen (OAuth) går via
 * egne ruter under /on-poynt/api/social, siden den er en nettleser-redirect.
 */
export const socialRouter = router({
  /** Hvilke plattformer som kan kobles til, og hva som er koblet. */
  status: memberProcedure.query(async ({ ctx }) => {
    const workspaceId = await getActiveWorkspaceId(ctx.userId);
    const accounts = await db
      .select(accountColumns)
      .from(onPoyntSocialAccount)
      .where(eq(onPoyntSocialAccount.workspaceId, workspaceId))
      .orderBy(onPoyntSocialAccount.createdAt);
    return {
      /** Instagram-appen er satt opp (INSTAGRAM_APP_ID/-SECRET). */
      instagramConfigured: getInstagramConfig() !== null,
      accounts,
    };
  }),

  /** Innleggene for bedriften, med engasjement regnet ut + en oppsummering. */
  posts: memberProcedure
    .input(
      z
        .object({
          sort: z.enum(["newest", "top"]).default("newest"),
          limit: z.number().int().min(1).max(100).default(60),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const workspaceId = await getActiveWorkspaceId(ctx.userId);
      const sort = input?.sort ?? "newest";
      const limit = input?.limit ?? 60;

      const rows = await db
        .select()
        .from(onPoyntSocialPost)
        .where(eq(onPoyntSocialPost.workspaceId, workspaceId))
        .orderBy(desc(onPoyntSocialPost.postedAt))
        .limit(100);

      const posts = rows.map((row) => ({
        id: row.id,
        provider: row.provider,
        caption: row.caption,
        mediaType: row.mediaType,
        mediaProductType: row.mediaProductType,
        // Videoer har et eget stillbilde; bilder bruker selve bildet.
        imageUrl: row.thumbnailUrl ?? row.mediaUrl,
        permalink: row.permalink,
        postedAt: row.postedAt,
        likeCount: row.likeCount,
        commentsCount: row.commentsCount,
        insights: row.insights,
        engagement: engagementOf(row),
        engagementRate: engagementRateOf(row),
      }));
      if (sort === "top") posts.sort((a, b) => b.engagement - a.engagement);

      return { summary: summarizePosts(rows), posts: posts.slice(0, limit) };
    }),

  /** Hent ferske innlegg og tall fra plattformen nå. */
  sync: memberProcedure
    .input(z.object({ accountId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const account = await requireAccount(ctx.userId, input.accountId);
      if (
        account.lastSyncedAt &&
        Date.now() - account.lastSyncedAt.getTime() < MIN_SYNC_INTERVAL_MS
      ) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "Innleggene ble nettopp oppdatert. Prøv igjen om et minutt.",
        });
      }
      try {
        return await syncSocialAccount(account.id);
      } catch (error) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            error instanceof Error
              ? error.message
              : "Kunne ikke hente innleggene.",
        });
      }
    }),

  /** Koble fra: sletter kontoen, tokenet og alle innleggene vi har hentet. */
  disconnect: memberProcedure
    .input(z.object({ accountId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const account = await requireAccount(ctx.userId, input.accountId);
      await db
        .delete(onPoyntSocialAccount)
        .where(eq(onPoyntSocialAccount.id, account.id));
      return { ok: true };
    }),
});
