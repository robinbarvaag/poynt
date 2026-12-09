import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
  buildAuthorizeUrl,
  mapInsights,
  mapMedia,
  parseSignedRequest,
} from "@poynt/on-poynt-api/lib/social/instagram";
import {
  buildSocialContextBlock,
  engagementOf,
  engagementRateOf,
  summarizePosts,
  topPosts,
} from "@poynt/on-poynt-api/lib/social/post-stats";
import {
  decryptToken,
  encryptToken,
} from "@poynt/on-poynt-api/lib/social/token-crypto";

const post = (
  over: Partial<Parameters<typeof engagementOf>[0]> & { caption?: string } = {}
) => ({
  likeCount: 10,
  commentsCount: 2,
  insights: null,
  postedAt: new Date("2026-11-01T10:00:00Z"),
  caption: "Hei",
  ...over,
});

describe("engasjement", () => {
  test("bruker plattformens totaltall når det finnes", () => {
    expect(
      engagementOf(post({ insights: { totalInteractions: 40, saved: 5 } }))
    ).toBe(40);
  });

  test("summerer det vi vet ellers", () => {
    expect(engagementOf(post({ insights: { saved: 3, shares: 1 } }))).toBe(16);
  });

  test("skjulte likerklikk teller som null", () => {
    expect(engagementOf(post({ likeCount: null, commentsCount: null }))).toBe(
      0
    );
  });

  test("rate krever rekkevidde", () => {
    expect(engagementRateOf(post())).toBeNull();
    expect(
      engagementRateOf(
        post({ insights: { reach: 200, totalInteractions: 20 } })
      )
    ).toBe(10);
  });

  test("topPosts sorterer best først uten å endre originalen", () => {
    const posts = [post({ likeCount: 1 }), post({ likeCount: 50 })];
    expect(topPosts(posts, 1)[0]?.likeCount).toBe(50);
    expect(posts[0]?.likeCount).toBe(1);
  });
});

describe("summarizePosts", () => {
  test("tom liste", () => {
    expect(summarizePosts([])).toEqual({
      postCount: 0,
      averageEngagement: 0,
      averageReach: null,
      postsPerWeek: null,
    });
  });

  test("snitt og frekvens", () => {
    const summary = summarizePosts([
      post({
        postedAt: new Date("2026-11-01T10:00:00Z"),
        insights: { reach: 100 },
      }),
      post({
        postedAt: new Date("2026-11-15T10:00:00Z"),
        insights: { reach: 300 },
      }),
    ]);
    expect(summary.postCount).toBe(2);
    expect(summary.averageEngagement).toBe(12);
    expect(summary.averageReach).toBe(200);
    expect(summary.postsPerWeek).toBe(1);
  });

  test("under én uke gir ingen frekvens", () => {
    const summary = summarizePosts([
      post({ postedAt: new Date("2026-11-01T10:00:00Z") }),
      post({ postedAt: new Date("2026-11-02T10:00:00Z") }),
    ]);
    expect(summary.postsPerWeek).toBeNull();
  });
});

describe("buildSocialContextBlock", () => {
  test("tom uten tekster", () => {
    expect(buildSocialContextBlock([post({ caption: "  " })])).toBe("");
  });

  test("tar de beste, forkorter lange tekster", () => {
    const block = buildSocialContextBlock(
      [
        post({ caption: "Svak", likeCount: 1 }),
        post({ caption: `Sterk ${"x".repeat(400)}`, likeCount: 99 }),
      ],
      { count: 1, maxCaptionLength: 50 }
    );
    expect(block).toContain("Sterk");
    expect(block).not.toContain("Svak");
    expect(block).toContain("…");
  });
});

describe("Instagram-klienten", () => {
  test("autoriseringslenka har scope, state og redirect", () => {
    const url = new URL(
      buildAuthorizeUrl(
        { appId: "123", appSecret: "hemmelig" },
        "https://poynt.no/on-poynt/api/social/instagram/callback",
        "abc"
      )
    );
    expect(url.origin).toBe("https://www.instagram.com");
    expect(url.searchParams.get("client_id")).toBe("123");
    expect(url.searchParams.get("state")).toBe("abc");
    expect(url.searchParams.get("scope")).toContain("instagram_business_basic");
    // Hemmeligheten skal aldri i en lenke brukeren får se.
    expect(url.toString()).not.toContain("hemmelig");
  });

  test("mapMedia tåler manglende felter", () => {
    const media = mapMedia({ id: "1" });
    expect(media).toMatchObject({
      id: "1",
      caption: null,
      likeCount: null,
      postedAt: null,
    });
  });

  test("mapMedia leser tidsstempel", () => {
    const media = mapMedia({ id: "1", timestamp: "2026-11-20T08:30:00+0000" });
    expect(media.postedAt?.toISOString()).toBe("2026-11-20T08:30:00.000Z");
  });

  test("mapInsights plukker kjente metrikker", () => {
    expect(
      mapInsights([
        { name: "reach", values: [{ value: 120 }] },
        { name: "total_interactions", values: [{ value: 14 }] },
        { name: "ukjent", values: [{ value: 1 }] },
      ])
    ).toEqual({ reach: 120, totalInteractions: 14 });
    expect(mapInsights([])).toBeNull();
  });

  test("signed_request: ekte signatur godtas, falsk avvises", () => {
    const secret = "app-hemmelighet";
    const payload = Buffer.from(
      JSON.stringify({ user_id: 17841400000000000, algorithm: "HMAC-SHA256" })
    ).toString("base64url");
    const signature = createHmac("sha256", secret)
      .update(payload)
      .digest("base64url");

    expect(parseSignedRequest(`${signature}.${payload}`, secret)?.user_id).toBe(
      "17841400000000000"
    );
    expect(parseSignedRequest(`${signature}.${payload}`, "feil")).toBeNull();
    expect(parseSignedRequest("tull", secret)).toBeNull();
  });
});

describe("token-kryptering", () => {
  test("rundtur, og ulik chiffertekst hver gang", () => {
    process.env.SOCIAL_TOKEN_SECRET = "test-hemmelighet";
    const a = encryptToken("IGQVJ-token");
    const b = encryptToken("IGQVJ-token");
    expect(a).not.toBe(b);
    expect(a).not.toContain("IGQVJ");
    expect(decryptToken(a)).toBe("IGQVJ-token");
  });

  test("tukling og feil nøkkel avvises", () => {
    process.env.SOCIAL_TOKEN_SECRET = "test-hemmelighet";
    const stored = encryptToken("token");
    const parts = stored.split(".");
    const tampered = [...parts.slice(0, 3), `${parts[3]}AA`].join(".");
    expect(() => decryptToken(tampered)).toThrow();

    process.env.SOCIAL_TOKEN_SECRET = "en-annen";
    expect(() => decryptToken(stored)).toThrow();
  });
});
