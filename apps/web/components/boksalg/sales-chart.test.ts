import { describe, expect, test } from "bun:test";
import { axisCap, toWeeks, withoutBulk } from "./sales-chart";

const day = (soldIn: number, sellThrough: number) => ({
  date: "2026-10-20",
  soldIn,
  sellThrough,
});

describe("axisCap", () => {
  test("følger hyllesalget og kapper de store innkjøpene", () => {
    const axis = axisCap([
      day(300, 0),
      day(303, 0),
      day(56, 0),
      day(8, 23),
      day(2, 3),
    ]);
    expect(axis?.cap).toBe(25);
    expect(axis?.ticks).toEqual([0, 5, 10, 15, 20, 25]);
  });

  test("tar med små innkjøp av samme størrelse som hyllesalget", () => {
    expect(axisCap([day(300, 0), day(12, 0), day(0, 7)])?.cap).toBe(15);
  });

  test("vanlig akse uten hyllesalg", () => {
    expect(axisCap([day(300, 0), day(56, 0)])).toBeNull();
  });

  test("vanlig akse når ingenting stikker over", () => {
    expect(axisCap([day(4, 6), day(2, 3)])).toBeNull();
  });
});

describe("withoutBulk", () => {
  test("tar ut innkjøpene over taket, men beholder hyllesalget", () => {
    const { points, hidden } = withoutBulk([
      day(303, 2),
      day(60, 0),
      day(16, 0),
      day(0, 23),
    ]);
    expect(hidden.map((p) => p.soldIn)).toEqual([303, 60]);
    expect(points.map((p) => p.soldIn)).toEqual([0, 0, 16, 0]);
    expect(points[0]?.sellThrough).toBe(2);
    expect(axisCap(points)).toBeNull();
  });

  test("ingenting skjules når ingenting stikker over", () => {
    expect(withoutBulk([day(4, 6), day(2, 3)]).hidden).toEqual([]);
  });
});

describe("toWeeks", () => {
  test("summerer dagene per ISO-uke og bruker første dag i uka som dato", () => {
    const weeks = toWeeks([
      { date: "2026-11-29", soldIn: 1, sellThrough: 0 }, // søndag, uke 48
      { date: "2026-11-30", soldIn: 2, sellThrough: 1 }, // mandag, uke 49
      { date: "2026-12-06", soldIn: 3, sellThrough: 4 }, // søndag, uke 49
      { date: "2026-12-07", soldIn: 0, sellThrough: 5 }, // mandag, uke 50
    ]);
    expect(weeks).toEqual([
      { date: "2026-11-29", soldIn: 1, sellThrough: 0, week: 48 },
      { date: "2026-11-30", soldIn: 5, sellThrough: 5, week: 49 },
      { date: "2026-12-07", soldIn: 0, sellThrough: 5, week: 50 },
    ]);
  });

  test("holder uke 53 og uke 1 fra hverandre over årsskiftet", () => {
    const weeks = toWeeks([
      { date: "2026-12-31", soldIn: 1, sellThrough: 0 }, // torsdag, uke 53
      { date: "2027-01-04", soldIn: 1, sellThrough: 0 }, // mandag, uke 1
    ]);
    expect(weeks.map((w) => w.week)).toEqual([53, 1]);
  });
});
