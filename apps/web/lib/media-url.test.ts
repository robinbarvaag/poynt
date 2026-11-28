import { describe, expect, test } from "bun:test";
import { toBlobMediaUrl, toRelativeMediaUrl } from "./media-url";

const BLOB = "https://abc123.public.blob.vercel-storage.com";

describe("toRelativeMediaUrl", () => {
  test("stripper verten fra app-servert media", () => {
    expect(
      toRelativeMediaUrl("http://localhost:3000/api/media/file/a.jpg")
    ).toBe("/api/media/file/a.jpg");
  });

  test("lar eksterne og allerede relative adresser stå", () => {
    expect(toRelativeMediaUrl("https://images.pexels.com/a.jpg")).toBe(
      "https://images.pexels.com/a.jpg"
    );
    expect(toRelativeMediaUrl("/api/media/file/a.jpg")).toBe(
      "/api/media/file/a.jpg"
    );
  });
});

describe("toBlobMediaUrl", () => {
  test("peker mediefiler rett på Blob", () => {
    expect(toBlobMediaUrl("/api/media/file/bok-2400x1800.webp", BLOB)).toBe(
      `${BLOB}/bok-2400x1800.webp`
    );
    expect(
      toBlobMediaUrl("https://www.poynt.no/api/media/file/bok.jpg", BLOB)
    ).toBe(`${BLOB}/bok.jpg`);
  });

  test("beholder kodingen av mellomrom og æøå, og koder rå filnavn", () => {
    expect(
      toBlobMediaUrl("/api/media/file/Bilde%2008.09%20kl%C3%B8kken.png", BLOB)
    ).toBe(`${BLOB}/Bilde%2008.09%20kl%C3%B8kken.png`);
    expect(toBlobMediaUrl("/api/media/file/min fil.png", BLOB)).toBe(
      `${BLOB}/min%20fil.png`
    );
  });

  test("dropper spørrestreng", () => {
    expect(toBlobMediaUrl("/api/media/file/a.jpg?v=2", BLOB)).toBe(
      `${BLOB}/a.jpg`
    );
  });

  test("uten Blob-adresse brukes den relative stien (lokal lagring)", () => {
    expect(
      toBlobMediaUrl("http://localhost:3000/api/media/file/a.jpg", "")
    ).toBe("/api/media/file/a.jpg");
  });

  test("rører ikke andre adresser", () => {
    expect(toBlobMediaUrl("https://images.pexels.com/a.jpg", BLOB)).toBe(
      "https://images.pexels.com/a.jpg"
    );
    expect(toBlobMediaUrl("/api/media/123", BLOB)).toBe("/api/media/123");
    expect(toBlobMediaUrl("/api/media/file/mappe/a.jpg", BLOB)).toBe(
      "/api/media/file/mappe/a.jpg"
    );
    expect(toBlobMediaUrl("/api/media/file/%E0%A4%A.jpg", BLOB)).toBe(
      "/api/media/file/%E0%A4%A.jpg"
    );
  });
});
