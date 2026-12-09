import { describe, expect, test } from "bun:test";
import {
  planMonthYear,
  planPeriodLabel,
  rollingPlanMonths,
} from "@poynt/on-poynt-validators";
import { deriveDay, deriveISODate, weekSlots } from "./scheduled-posts";

describe("rollingPlanMonths", () => {
  test("går 12 måneder fram, over årsskiftet", () => {
    const span = rollingPlanMonths(new Date(2026, 10, 29)); // 29. nov 2026
    expect(span).toHaveLength(12);
    expect(span[0]).toEqual({ year: 2026, month: 11 });
    expect(span[1]).toEqual({ year: 2026, month: 12 });
    expect(span[2]).toEqual({ year: 2027, month: 1 });
    expect(span[11]).toEqual({ year: 2027, month: 10 });
  });

  test("januar holder seg i samme år", () => {
    const span = rollingPlanMonths(new Date(2027, 0, 3));
    expect(span[0]).toEqual({ year: 2027, month: 1 });
    expect(span[11]).toEqual({ year: 2027, month: 12 });
  });
});

describe("planMonthYear", () => {
  test("året på måneden vinner over planens år", () => {
    expect(planMonthYear({ year: 2027 }, { year: 2026 })).toBe(2027);
  });
  test("eldre planer uten år per måned bruker planens år", () => {
    expect(planMonthYear({}, { year: 2026 })).toBe(2026);
  });
});

describe("planPeriodLabel", () => {
  test("viser perioden når planen krysser årsskiftet", () => {
    expect(
      planPeriodLabel({
        year: 2026,
        months: [
          { month: 11, year: 2026 },
          { month: 12, year: 2026 },
          { month: 10, year: 2027 },
        ],
      })
    ).toBe("nov. 2026 – okt. 2027");
  });
  test("bare året for en eldre plan", () => {
    expect(planPeriodLabel({ year: 2026, months: [{ month: 11 }] })).toBe(
      "2026"
    );
  });
});

describe("forslag i samme uke", () => {
  test("spres utover uka i stedet for å havne på samme dag", () => {
    const posts = [{ week: 2 }, { week: 2 }, { week: 3 }, { week: 2 }];
    const slots = weekSlots(posts);
    expect(slots).toEqual([0, 1, 0, 2]);
    const days = posts.map((p, i) => deriveDay(p.week, slots[i], 30));
    expect(days).toEqual([9, 11, 16, 13]);
  });

  test("uke 5 bruker hele måneden (ikke klamret til 28)", () => {
    expect(deriveISODate(2026, 11, 5)).toBe("2026-11-30");
    expect(deriveISODate(2027, 2, 5)).toBe("2027-02-28");
  });
});
