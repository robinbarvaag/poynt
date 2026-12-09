import { createHmac, timingSafeEqual } from "node:crypto";
import type { SocialPostInsights } from "@poynt/on-poynt-db/schema";

/**
 * Klient for «Instagram API with Instagram Login» (Metas offisielle vei for å
 * lese en bedrifts-/creator-kontos EGNE innlegg). Ingen Facebook-side trengs.
 * Personlige kontoer støttes ikke av Meta — medlemmet må ha bedrifts- eller
 * creator-konto (gratis å bytte til i Instagram-appen).
 *
 * Alt her er rene HTTP-kall; lagring og synk bor i sync.ts. Oppsett i Metas
 * utviklerkonsoll + hva som må godkjennes: docs/SOSIALE-MEDIER.md.
 */

/** Graph-versjonen vi er testet mot. Kan overstyres uten deploy av kode. */
const GRAPH_VERSION = process.env.INSTAGRAM_GRAPH_VERSION || "v27.0";
const GRAPH = `https://graph.instagram.com/${GRAPH_VERSION}`;

/** Lesetilgang til profil + innlegg, og til innsikt (rekkevidde, lagringer …). */
export const INSTAGRAM_SCOPES = [
  "instagram_business_basic",
  "instagram_business_manage_insights",
];

export interface InstagramConfig {
  appId: string;
  appSecret: string;
}

/** `null` når appen ikke er satt opp — da skjules «Koble til»-knappen. */
export function getInstagramConfig(): InstagramConfig | null {
  const appId = process.env.INSTAGRAM_APP_ID;
  const appSecret = process.env.INSTAGRAM_APP_SECRET;
  return appId && appSecret ? { appId, appSecret } : null;
}

export class InstagramApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Metas feilkode. 190 = tokenet er ugyldig/utløpt → koble til på nytt. */
    readonly code?: number
  ) {
    super(message);
    this.name = "InstagramApiError";
  }

  get needsReauth(): boolean {
    return this.code === 190 || this.status === 401;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, cache: "no-store" });
  const body = (await res.json().catch(() => null)) as
    | (T & {
        error?: { message?: string; code?: number };
        error_message?: string;
        error_type?: string;
      })
    | null;
  if (!res.ok || !body || body.error || body.error_message) {
    throw new InstagramApiError(
      body?.error?.message ||
        body?.error_message ||
        `Instagram svarte ${res.status}`,
      res.status,
      body?.error?.code
    );
  }
  return body;
}

export function buildAuthorizeUrl(
  config: InstagramConfig,
  redirectUri: string,
  state: string
): string {
  const params = new URLSearchParams({
    client_id: config.appId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: INSTAGRAM_SCOPES.join(","),
    state,
  });
  return `https://www.instagram.com/oauth/authorize?${params}`;
}

export interface InstagramToken {
  accessToken: string;
  /** Kontoens id hos Instagram (app-scopet). */
  userId: string;
  expiresAt: Date | null;
}

/**
 * Bytter engangskoden fra innloggingen mot et langtlevende token (60 dager).
 * To steg hos Meta: kode → korttlevende (1 t) → langtlevende.
 */
export async function exchangeCodeForToken(
  config: InstagramConfig,
  redirectUri: string,
  code: string
): Promise<InstagramToken> {
  type ShortLived = { access_token: string; user_id: string | number };
  const short = await request<ShortLived | { data: ShortLived[] }>(
    "https://api.instagram.com/oauth/access_token",
    {
      method: "POST",
      body: new URLSearchParams({
        client_id: config.appId,
        client_secret: config.appSecret,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
        code,
      }),
    }
  );
  // Meta har levert begge formene (flat og pakket i `data`).
  const flat = "data" in short ? short.data[0] : short;
  if (!flat?.access_token) {
    throw new InstagramApiError("Fikk ikke noe token fra Instagram", 502);
  }

  const long = await request<{ access_token: string; expires_in?: number }>(
    `https://graph.instagram.com/access_token?${new URLSearchParams({
      grant_type: "ig_exchange_token",
      client_secret: config.appSecret,
      access_token: flat.access_token,
    })}`
  );
  return {
    accessToken: long.access_token,
    userId: String(flat.user_id),
    expiresAt: expiryFrom(long.expires_in),
  };
}

/**
 * Forlenger et langtlevende token med nye 60 dager. Meta krever at tokenet er
 * minst 24 timer gammelt og ikke utløpt — er det utløpt, må medlemmet koble
 * til på nytt.
 */
export async function refreshToken(
  accessToken: string
): Promise<{ accessToken: string; expiresAt: Date | null }> {
  const res = await request<{ access_token: string; expires_in?: number }>(
    `https://graph.instagram.com/refresh_access_token?${new URLSearchParams({
      grant_type: "ig_refresh_token",
      access_token: accessToken,
    })}`
  );
  return {
    accessToken: res.access_token,
    expiresAt: expiryFrom(res.expires_in),
  };
}

function expiryFrom(expiresIn?: number): Date | null {
  return expiresIn ? new Date(Date.now() + expiresIn * 1000) : null;
}

export interface InstagramProfile {
  username: string | null;
  name: string | null;
  profilePictureUrl: string | null;
  followersCount: number | null;
}

export async function fetchProfile(
  accessToken: string
): Promise<InstagramProfile> {
  const me = await request<{
    username?: string;
    name?: string;
    profile_picture_url?: string;
    followers_count?: number;
  }>(
    `${GRAPH}/me?${new URLSearchParams({
      fields: "user_id,username,name,profile_picture_url,followers_count",
      access_token: accessToken,
    })}`
  );
  return {
    username: me.username ?? null,
    name: me.name ?? null,
    profilePictureUrl: me.profile_picture_url ?? null,
    followersCount: me.followers_count ?? null,
  };
}

export interface InstagramMedia {
  id: string;
  caption: string | null;
  mediaType: string | null;
  mediaProductType: string | null;
  mediaUrl: string | null;
  thumbnailUrl: string | null;
  permalink: string | null;
  postedAt: Date | null;
  likeCount: number | null;
  commentsCount: number | null;
}

interface RawMedia {
  id: string;
  caption?: string;
  media_type?: string;
  media_product_type?: string;
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
  like_count?: number;
  comments_count?: number;
}

/** Oversetter Metas felter til våre. Alt utenom `id` kan mangle. */
export function mapMedia(raw: RawMedia): InstagramMedia {
  const posted = raw.timestamp ? new Date(raw.timestamp) : null;
  return {
    id: raw.id,
    caption: raw.caption ?? null,
    mediaType: raw.media_type ?? null,
    mediaProductType: raw.media_product_type ?? null,
    // `media_url` utelates for bl.a. videoer med opphavsrettsbeskyttet lyd.
    mediaUrl: raw.media_url ?? null,
    thumbnailUrl: raw.thumbnail_url ?? null,
    permalink: raw.permalink ?? null,
    postedAt: posted && !Number.isNaN(posted.getTime()) ? posted : null,
    // `like_count` utelates når eieren har skjult likerklikk.
    likeCount: raw.like_count ?? null,
    commentsCount: raw.comments_count ?? null,
  };
}

const MEDIA_FIELDS =
  "id,caption,media_type,media_product_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count";

/** De nyeste innleggene, nyeste først. Følger sidene til `max` er nådd. */
export async function fetchRecentMedia(
  accessToken: string,
  max = 100
): Promise<InstagramMedia[]> {
  const items: InstagramMedia[] = [];
  let url: string | undefined = `${GRAPH}/me/media?${new URLSearchParams({
    fields: MEDIA_FIELDS,
    limit: String(Math.min(max, 50)),
    access_token: accessToken,
  })}`;

  while (url && items.length < max) {
    const page: { data?: RawMedia[]; paging?: { next?: string } } =
      await request(url);
    for (const raw of page.data ?? []) items.push(mapMedia(raw));
    url = page.paging?.next;
  }
  return items.slice(0, max);
}

/**
 * Innsikt for ett innlegg. Metrikkene er de som er gyldige for både FEED og
 * REELS i dag (`impressions`/`plays` er utfaset). Tallene henger opptil 48
 * timer etter. Returnerer `null` når Meta ikke har innsikt for innlegget
 * (f.eks. publisert før kontoen ble bedriftskonto) — det er ikke en feil.
 */
export async function fetchMediaInsights(
  accessToken: string,
  mediaId: string
): Promise<SocialPostInsights | null> {
  try {
    const res = await request<{
      data?: { name: string; values?: { value?: number }[] }[];
    }>(
      `${GRAPH}/${mediaId}/insights?${new URLSearchParams({
        metric: "reach,views,saved,shares,total_interactions",
        access_token: accessToken,
      })}`
    );
    return mapInsights(res.data ?? []);
  } catch (error) {
    if (error instanceof InstagramApiError && error.needsReauth) throw error;
    return null;
  }
}

export function mapInsights(
  data: { name: string; values?: { value?: number }[] }[]
): SocialPostInsights | null {
  const insights: SocialPostInsights = {};
  const keys: Record<string, keyof SocialPostInsights> = {
    reach: "reach",
    views: "views",
    saved: "saved",
    shares: "shares",
    total_interactions: "totalInteractions",
  };
  for (const metric of data) {
    const key = keys[metric.name];
    const value = metric.values?.[0]?.value;
    if (key && typeof value === "number") insights[key] = value;
  }
  return Object.keys(insights).length > 0 ? insights : null;
}

/**
 * Leser Metas `signed_request` (brukes i avkoblings- og slettekallene):
 * `<signatur>.<payload>` i base64url, signert med HMAC-SHA256 og app-hemmeligheten.
 * Returnerer `null` hvis signaturen ikke stemmer.
 */
export function parseSignedRequest(
  signedRequest: string,
  appSecret: string
): { user_id?: string; issued_at?: number } | null {
  const [signature, payload] = signedRequest.split(".");
  if (!signature || !payload) return null;

  const expected = createHmac("sha256", appSecret).update(payload).digest();
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return {
      user_id: data.user_id === undefined ? undefined : String(data.user_id),
      issued_at: data.issued_at,
    };
  } catch {
    return null;
  }
}
