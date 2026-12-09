import {
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { onPoyntSchema } from "./_schema";
import { onPoyntUser } from "./auth";
import { onPoyntWorkspace } from "./workspace";

/** Plattformene vi kan koble til. `text` + union (ikke pg-enum), som ellers. */
export type SocialProvider = "instagram" | "facebook" | "linkedin" | "tiktok";

/** `needs_reauth`: tokenet er utløpt/trukket tilbake — medlemmet må koble til på nytt. */
export type SocialAccountStatus = "active" | "needs_reauth";

/** Innsikt fra plattformen for ett innlegg. Alt er valgfritt — ikke alle
 *  innleggstyper (eller kontoer) gir alle tall. */
export interface SocialPostInsights {
  reach?: number;
  views?: number;
  saved?: number;
  shares?: number;
  totalInteractions?: number;
}

/**
 * En sosial konto koblet til en bedrift (workspace). Én rad per konto hos
 * plattformen; bedriften eier koblingen, ikke personen som trykket «Koble til»
 * (`connectedByUserId` er bare sporbarhet).
 *
 * `accessToken` lagres KRYPTERT (AES-256-GCM, se lib/social/token-crypto.ts i
 * @poynt/on-poynt-api) — aldri i klartekst, og aldri sendt til klienten.
 */
export const onPoyntSocialAccount = onPoyntSchema.table(
  "social_account",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => onPoyntWorkspace.id, { onDelete: "cascade" }),
    provider: text("provider").$type<SocialProvider>().notNull(),
    /** Kontoens id hos plattformen (Instagram: app-scoped user id). */
    providerAccountId: text("provider_account_id").notNull(),
    username: text("username"),
    displayName: text("display_name"),
    profilePictureUrl: text("profile_picture_url"),
    followersCount: integer("followers_count"),
    accessToken: text("access_token").notNull(),
    tokenExpiresAt: timestamp("token_expires_at"),
    status: text("status")
      .$type<SocialAccountStatus>()
      .notNull()
      .default("active"),
    /** Siste feil fra synk, vist til medlemmet i klartekst. */
    lastError: text("last_error"),
    lastSyncedAt: timestamp("last_synced_at"),
    connectedByUserId: text("connected_by_user_id").references(
      () => onPoyntUser.id,
      { onDelete: "set null" }
    ),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("social_account_workspace_idx").on(table.workspaceId),
    // Samme konto kan ikke kobles to ganger til samme bedrift.
    uniqueIndex("social_account_workspace_provider_account_uq").on(
      table.workspaceId,
      table.provider,
      table.providerAccountId
    ),
    // Meta sine avkoblings-/slettekall kommer med plattformens bruker-id.
    index("social_account_provider_account_idx").on(
      table.provider,
      table.providerAccountId
    ),
  ]
);

/**
 * Et innlegg hentet fra en koblet konto. Vi lagrer tekst, tall og lenker —
 * ikke selve bildet/videoen (mediefilene blir hos plattformen; `mediaUrl`
 * peker dit og kan utløpe, derfor oppdateres den ved hver synk).
 */
export const onPoyntSocialPost = onPoyntSchema.table(
  "social_post",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id")
      .notNull()
      .references(() => onPoyntSocialAccount.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => onPoyntWorkspace.id, { onDelete: "cascade" }),
    provider: text("provider").$type<SocialProvider>().notNull(),
    providerPostId: text("provider_post_id").notNull(),
    caption: text("caption"),
    /** IMAGE | VIDEO | CAROUSEL_ALBUM (Instagram) — fri tekst per plattform. */
    mediaType: text("media_type"),
    /** FEED | REELS | STORY (Instagram). */
    mediaProductType: text("media_product_type"),
    mediaUrl: text("media_url"),
    thumbnailUrl: text("thumbnail_url"),
    permalink: text("permalink"),
    postedAt: timestamp("posted_at"),
    likeCount: integer("like_count"),
    commentsCount: integer("comments_count"),
    insights: jsonb("insights").$type<SocialPostInsights>(),
    fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("social_post_account_provider_post_uq").on(
      table.accountId,
      table.providerPostId
    ),
    index("social_post_workspace_posted_idx").on(
      table.workspaceId,
      table.postedAt
    ),
  ]
);

export type OnPoyntSocialAccount = typeof onPoyntSocialAccount.$inferSelect;
export type NewOnPoyntSocialAccount = typeof onPoyntSocialAccount.$inferInsert;
export type OnPoyntSocialPost = typeof onPoyntSocialPost.$inferSelect;
export type NewOnPoyntSocialPost = typeof onPoyntSocialPost.$inferInsert;
