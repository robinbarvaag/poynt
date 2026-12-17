import { describe, expect, test } from "bun:test";
import { describeSubmissionStatus, emailOutcomeFor } from "./submission-status";

describe("emailOutcomeFor", () => {
  test("uten API-nøkkel sendes ingenting", () => {
    expect(emailOutcomeFor(false, { mode: "live" })).toBe("no-api-key");
  });
  test("følger leveringsmodusen", () => {
    expect(emailOutcomeFor(true, { mode: "live" })).toBe("sent");
    expect(emailOutcomeFor(true, { mode: "blocked" })).toBe("blocked");
    expect(emailOutcomeFor(true, { mode: "redirect", to: ["a@b.no"] })).toBe(
      "redirected"
    );
  });
});

describe("describeSubmissionStatus", () => {
  const at = "2026-12-17T12:00:00.000Z";

  test("vellykket søknad: lagret + e-post til begge", () => {
    const lines = describeSubmissionStatus({
      at,
      kind: "membership",
      application: "saved",
      emails: "sent",
      notified: ["hei@poynt.no"],
      confirmedTo: "kari@example.no",
    });
    expect(lines.map((line) => line.tone)).toEqual(["ok", "ok"]);
    expect(lines[1].text).toContain("hei@poynt.no");
    expect(lines[1].text).toContain("kari@example.no");
  });

  test("søknad uten e-post er en feil, ikke stillhet", () => {
    const lines = describeSubmissionStatus({
      at,
      kind: "membership",
      application: "missing-email",
      emails: "sent",
      notified: ["hei@poynt.no"],
    });
    expect(lines[0]).toMatchObject({ tone: "error", topic: "application" });
  });

  test("utenfor prod sier fra om at ingenting gikk ut", () => {
    const lines = describeSubmissionStatus({
      at,
      kind: "contact",
      emails: "blocked",
    });
    expect(lines).toEqual([
      expect.objectContaining({ tone: "warn", topic: "emails" }),
    ]);
  });

  test("feilet utsending viser feilmeldingen", () => {
    const lines = describeSubmissionStatus({
      at,
      kind: "contact",
      emails: "failed",
      emailError: "Invalid `to` field",
    });
    expect(lines[0].tone).toBe("error");
    expect(lines[0].text).toContain("Invalid `to` field");
  });

  test("ukjent skjema: ingen e-post", () => {
    const lines = describeSubmissionStatus({
      at,
      kind: "unrecognized",
      emails: "none",
    });
    expect(lines).toHaveLength(1);
    expect(lines[0].tone).toBe("warn");
  });
});
