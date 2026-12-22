// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Poll } from "#lib/polls/polls.js";

const account = vi.hoisted(() => ({
  enabled: true,
  profile: null as { sub: string } | null,
  signIn: vi.fn()
}));
vi.mock("#lib/account/account.svelte.js", () => ({ account }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({
    locale: "en",
    t: (key: string) => key,
    f: (key: string, values: object) => `${key} ${Object.values(values).join("/")}`
  })
}));
vi.stubGlobal(
  "IntersectionObserver",
  class {
    observe() {}
    disconnect() {}
  }
);
window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() })) as never;
const { supporter } = await import("#lib/account/supporter.svelte.js");
const { default: VoteView } = await import("./VoteView.svelte");
const { COUNTS_CHECK_MS } = await import("#lib/polls/votes.svelte.js");

const at = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString();
const poll = (id: string, closesAt: string, votes: readonly number[] = [3, 1]): Poll => ({
  id,
  title: { en: `Question ${id}` },
  opensAt: at(-2),
  closesAt,
  options: votes.map((count, index) => ({
    id: `${id}-${index}`,
    text: { en: `Option ${index}` },
    votes: count
  }))
});
const until = at(10);
const entitled = (level: number) => ({
  level,
  until: level ? until : null,
  adFree: { until: null },
  sources: []
});

type Answer = { status?: number; body: unknown };
let answers: Record<string, Answer>;
const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
  const { status = 200, body } = answers[`${init.method ?? "GET"} ${url}`] ?? {
    status: 502,
    body: {}
  };
  return new Response(JSON.stringify(body), { status });
});
const sent = (): unknown[] =>
  fetch.mock.calls
    .filter(([, init]) => init?.method === "PUT")
    .map(([, init]) => JSON.parse(init?.body as string));

const signIn = (level: number, allowance: number, votes: Record<string, number> = {}): void => {
  account.profile = { sub: "u1" };
  answers["GET /api/account/entitlements"] = { body: entitled(level) };
  answers["GET /api/account/votes"] = { body: { polls: [{ id: "p1", allowance, votes }] } };
  supporter.follow({ sub: "u1", token: async () => "t" });
};
const show = (polls: readonly Poll[] | null = [poll("p1", at(5))]) =>
  render(VoteView, { polls, now: Date.now() });
const button = (name: string, index = 0) =>
  screen.getAllByRole<HTMLButtonElement>("button", { name })[index]!;
const press = (name: string, index = 0) => fireEvent.click(button(name, index));
const counts = (): (string | null)[] =>
  screen.getAllByText(/^vote\.count/).map((each) => each.textContent!.split(" ")[1]!);

beforeEach(() => {
  answers = {};
  fetch.mockClear();
  vi.stubGlobal("fetch", fetch);
  account.profile = null;
});
afterEach(() => {
  cleanup();
  supporter.leave();
  vi.useRealTimers();
});

describe("/vote", () => {
  it("shows everyone the counts, open polls first, and how to vote", () => {
    show([poll("old", at(-1)), poll("p1", at(5))]);
    const titles = screen.getAllByRole("heading", { level: 2 }).map((each) => each.textContent);
    expect(titles).toEqual(["Question p1", "Question old"]);
    expect(counts()).toEqual(["3/3", "1/1", "3/3", "1/1"]);
    expect(screen.queryByRole("button", { name: "vote.more" })).toBeNull();
    expect(screen.getByRole("link", { name: "vote.support" }).getAttribute("href")).toBe(
      "/support"
    );
    expect(button("account.signIn")).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says when there are none, or that they could not be read", async () => {
    show([]);
    expect(screen.getByText("vote.none")).toBeTruthy();
    cleanup();
    show(null);
    answers["GET /api/polls"] = { body: { polls: [poll("p1", at(5))] } };
    await press("support.link.retry");
    expect(await screen.findByText("Question p1")).toBeTruthy();
  });

  it("lets a supporter spread and stack votes, sends them together and counts them", async () => {
    signIn(3, 3);
    show();
    await screen.findByText("vote.mine 0/3");
    expect(screen.queryByRole("link", { name: "vote.support" })).toBeNull();
    await press("vote.more", 0);
    await press("vote.more", 0);
    await press("vote.more", 1);
    expect(screen.getByText("vote.mine 3/3")).toBeTruthy();
    expect(button("vote.more", 1).disabled).toBe(true);
    expect(counts()).toEqual(["3/3", "1/1"]);

    const votes = { "p1-0": 2, "p1-1": 1 };
    answers["PUT /api/account/votes/p1"] = { body: { id: "p1", allowance: 3, votes } };
    await press("vote.send");
    await waitFor(() => expect(counts()).toEqual(["5/5", "2/2"]));
    expect(sent()).toEqual([{ votes }]);
    expect(button("vote.change").disabled).toBe(true);
  });

  it("moves a single vote by pressing another option", async () => {
    signIn(1, 1, { "p1-0": 1 });
    show();
    const option = (index: number) =>
      screen.findByRole("button", { name: `vote.title: Option ${index}` });
    expect((await option(0)).getAttribute("aria-pressed")).toBe("true");
    await fireEvent.click(await option(1));
    expect((await option(0)).getAttribute("aria-pressed")).toBe("false");
    answers["PUT /api/account/votes/p1"] = {
      body: { id: "p1", allowance: 1, votes: { "p1-1": 1 } }
    };
    await press("vote.change");
    await waitFor(() => expect(sent()).toEqual([{ votes: { "p1-1": 1 } }]));
    await waitFor(() => expect(counts()).toEqual(["2/2", "2/2"]));
  });

  it("only lets votes be taken back entirely once the support ended", async () => {
    signIn(0, 0, { "p1-0": 2 });
    show();
    await screen.findByText("vote.mine 2/0");
    await press("vote.less", 0);
    expect(button("vote.change").disabled).toBe(true);
    await press("vote.less", 0);
    expect(button("vote.change").disabled).toBe(false);
  });

  it("says why votes were refused and reads again what holds now", async () => {
    signIn(2, 2);
    show();
    await screen.findByText("vote.mine 0/2");
    await press("vote.more", 0);
    answers["PUT /api/account/votes/p1"] = { status: 409, body: { code: "POLL_CLOSED" } };
    answers["GET /api/polls"] = { body: { polls: [poll("p1", at(-1))] } };
    await press("vote.send");
    await waitFor(() => expect(screen.queryByRole("button", { name: "vote.more" })).toBeNull());
    expect(counts()).toEqual(["3/3", "1/1"]);
  });

  it("keeps the counts fresh, but not with ones from before the visitor's votes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    signIn(2, 2);
    show();
    await screen.findByText("vote.mine 0/2");
    answers["GET /api/polls"] = { body: { polls: [poll("p1", at(5), [4, 1])] } };
    await vi.advanceTimersByTimeAsync(COUNTS_CHECK_MS);
    await waitFor(() => expect(counts()).toEqual(["4/4", "1/1"]));

    await press("vote.more", 1);
    answers["PUT /api/account/votes/p1"] = {
      body: { id: "p1", allowance: 2, votes: { "p1-1": 1 } }
    };
    await press("vote.send");
    await waitFor(() => expect(counts()).toEqual(["4/4", "2/2"]));
    await vi.advanceTimersByTimeAsync(COUNTS_CHECK_MS);
    expect(counts()).toEqual(["4/4", "2/2"]);
    answers["GET /api/polls"] = { body: { polls: [poll("p1", at(5), [6, 2])] } };
    await vi.advanceTimersByTimeAsync(COUNTS_CHECK_MS);
    await waitFor(() => expect(counts()).toEqual(["6/6", "2/2"]));
  });
});
