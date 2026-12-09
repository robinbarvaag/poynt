import { describe, expect, test } from "bun:test";
import { createDeleteQueue, positionOf, reinsert } from "./undoable-delete";

const id = (x: { id: string }) => x.id;
const items = (...ids: string[]) => ids.map((i) => ({ id: i }));

describe("createDeleteQueue", () => {
  test("commit utfører slettingen én gang", async () => {
    const q = createDeleteQueue<string>();
    const calls: string[] = [];
    let committed = 0;
    q.schedule("a", {
      commit: async (ctx) => {
        calls.push(ctx);
      },
      restore: () => calls.push("restore"),
      onCommitted: () => {
        committed++;
      },
    });
    // onAutoClose og onDismiss kan begge fyre — bare den første teller.
    const [first, second] = await Promise.all([
      q.commit("a", "api"),
      q.commit("a", "api"),
    ]);
    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(calls).toEqual(["api"]);
    expect(committed).toBe(1);
    expect(q.size).toBe(0);
  });

  test("undo legger tilbake og hindrer senere commit", async () => {
    const q = createDeleteQueue<null>();
    let restored = 0;
    let deleted = 0;
    q.schedule("a", {
      commit: async () => {
        deleted++;
      },
      restore: () => {
        restored++;
      },
    });
    expect(q.undo("a")).toBe(true);
    expect(q.undo("a")).toBe(false);
    expect(await q.commit("a", null)).toBe(false);
    await q.flushAll(null);
    expect(restored).toBe(1);
    expect(deleted).toBe(0);
  });

  test("feil legger tilbake og melder fra", async () => {
    const q = createDeleteQueue<null>();
    const events: string[] = [];
    q.schedule("a", {
      commit: async () => {
        throw new Error("nei");
      },
      restore: () => events.push("restore"),
      onError: () => events.push("error"),
      onCommitted: () => events.push("committed"),
    });
    expect(await q.commit("a", null)).toBe(false);
    expect(events).toEqual(["restore", "error"]);
  });

  test("samme nøkkel kan ikke køes to ganger", () => {
    const q = createDeleteQueue<null>();
    const entry = { commit: async () => {}, restore: () => {} };
    expect(q.schedule("a", entry)).toBe(true);
    expect(q.schedule("a", entry)).toBe(false);
    expect(q.size).toBe(1);
  });

  test("flushAll tømmer køen synkront og utfører alt", async () => {
    const q = createDeleteQueue<string>();
    const deleted: string[] = [];
    for (const key of ["a", "b", "c"]) {
      q.schedule(key, {
        commit: async (ctx) => {
          deleted.push(`${key}:${ctx}`);
        },
        restore: () => {},
      });
    }
    const done = q.flushAll("keepalive");
    // Før await — et onDismiss som kommer nå skal ikke finne noe.
    expect(q.size).toBe(0);
    expect(await q.commit("a", "trpc")).toBe(false);
    await done;
    expect(deleted.sort()).toEqual([
      "a:keepalive",
      "b:keepalive",
      "c:keepalive",
    ]);
  });
});

describe("positionOf + reinsert", () => {
  test("legger tilbake på samme plass", () => {
    const list = items("a", "b", "c");
    const pos = positionOf(list, "b", id);
    expect(pos).toEqual({ index: 1, nextKey: "c" });
    const without = list.filter((x) => x.id !== "b");
    expect(reinsert(without, { id: "b" }, pos, id).map(id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  test("følger naboen når noe foran er slettet i mellomtiden", () => {
    const list = items("a", "b", "c", "d");
    const pos = positionOf(list, "c", id);
    const now = items("b", "d"); // a og c borte
    expect(reinsert(now, { id: "c" }, pos, id).map(id)).toEqual([
      "b",
      "c",
      "d",
    ]);
  });

  test("siste element og forsvunnet nabo faller tilbake på indeksen", () => {
    const list = items("a", "b", "c");
    const last = positionOf(list, "c", id);
    expect(last).toEqual({ index: 2, nextKey: null });
    expect(reinsert(items("a", "b"), { id: "c" }, last, id).map(id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    const mid = positionOf(list, "b", id);
    // c er også slettet — indeksen avgrenses til lista.
    expect(reinsert(items("a"), { id: "b" }, mid, id).map(id)).toEqual([
      "a",
      "b",
    ]);
  });

  test("legger ikke inn dobbelt", () => {
    const list = items("a", "b");
    expect(
      reinsert(list, { id: "a" }, { index: 0, nextKey: "b" }, id).map(id)
    ).toEqual(["a", "b"]);
  });
});
