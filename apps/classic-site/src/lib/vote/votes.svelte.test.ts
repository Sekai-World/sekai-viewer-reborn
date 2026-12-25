// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supporter = vi.hoisted(() => ({ as: (ask: (token: string) => unknown) => ask("t") }));
vi.mock("#classic/account/supporter.svelte.js", () => ({ supporter }));
const { PollVotes } = await import("./votes.svelte.js");

const poll = {
  id: "p1",
  title: { en: "Q" },
  opensAt: "2026-12-20T00:00:00.000Z",
  closesAt: "2027-12-20T00:00:00.000Z",
  options: [{ id: "a", text: { en: "A" }, votes: 3 }]
};
const mine = (allowance: number, votes: object, id = "p1") => ({ id, allowance, votes });

/** Requests in order, each answered by hand. */
let waiting: { url: string; answer: (body: unknown) => void }[];
beforeEach(() => {
  waiting = [];
  sessionStorage.clear();
  vi.stubGlobal("fetch", (url: string) => {
    return new Promise((resolve) => {
      waiting.push({ url, answer: (body) => resolve(Response.json(body)) });
    });
  });
});
afterEach(() => vi.unstubAllGlobals());
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("PollVotes", () => {
  it("refreshes the public counts using the Classic base", async () => {
    const votes = new PollVotes(null);
    const loaded = votes.refresh();
    expect(waiting[0]?.url).toBe("/classic/api/polls");
    waiting[0]!.answer({ polls: [poll] });
    await loaded;
    expect(votes.polls).toEqual([poll]);
  });

  it("ignores votes that finish after sign-out", async () => {
    const votes = new PollVotes([poll]);
    const loaded = votes.loadMine("u1", 1);
    await settle();
    waiting[0]!.answer({ polls: [mine(1, {})] });
    await loaded;
    const cast = votes.cast("p1", { a: 1 });
    await votes.loadMine(undefined, 0);
    await settle();
    waiting[1]!.answer(mine(1, { a: 1 }));
    await cast;
    expect(votes.mine).toBeNull();
    expect(sessionStorage.getItem("classic_vote_counts")).toBeNull();
  });

  it("keeps replacement counts in the Classic cache only", async () => {
    const votes = new PollVotes([poll]);
    const cast = votes.cast("p1", { a: 2 });
    expect(waiting[0]?.url).toBe("/classic/api/account/votes/p1");
    waiting[0]!.answer(mine(2, { a: 2 }));
    await cast;
    expect(sessionStorage.getItem("classic_vote_counts")).toBeTruthy();
    expect(sessionStorage.getItem("neo_vote_counts")).toBeNull();
  });

  it("counts votes whose read came in before the answer to casting them", async () => {
    const votes = new PollVotes([poll]);
    const loaded = votes.loadMine("u1", 3);
    const cast = votes.cast("p1", { a: 3 });
    await settle();
    waiting[0]!.answer({ polls: [mine(3, { a: 3 })] });
    await loaded;
    waiting[1]!.answer(mine(3, { a: 3 }));
    await cast;
    expect(votes.polls?.[0]?.options[0]?.votes).toBe(6);
  });

  it("reads own votes again when votes were cast meanwhile", async () => {
    const votes = new PollVotes([poll]);
    void votes.loadMine("u1", 3);
    const cast = votes.cast("p1", { a: 1 });
    await settle();
    waiting[1]!.answer(mine(1, { a: 1 }));
    await cast;
    waiting[0]!.answer({ polls: [mine(1, {}), mine(1, {}, "p2")] });
    await settle();
    expect(votes.mine?.get("p1")?.votes).toEqual({ a: 1 });
    waiting[2]!.answer({ polls: [mine(5, { a: 1 }), mine(5, {}, "p2")] });
    await settle();
    expect(votes.mine?.get("p2")?.allowance).toBe(5);
  });

  it("counts votes that arrived though their answer was lost", async () => {
    const votes = new PollVotes([poll]);
    const first = votes.loadMine("u1", 3);
    await settle();
    waiting[0]!.answer({ polls: [mine(3, {})] });
    await first;
    const cast = votes.cast("p1", { a: 2 });
    await settle();
    waiting[1]!.answer({});
    await expect(cast).rejects.toThrow();
    expect(votes.polls?.[0]?.options[0]?.votes).toBe(3);
    const loaded = votes.loadMine("u1", 3);
    await settle();
    waiting[2]!.answer({ polls: [mine(3, { a: 2 })] });
    await loaded;
    expect(votes.polls?.[0]?.options[0]?.votes).toBe(5);
    expect(votes.mineLevel).toBe(3);
  });
});
