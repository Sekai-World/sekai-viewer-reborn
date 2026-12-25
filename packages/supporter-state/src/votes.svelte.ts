// The polls of /vote and the visitor's votes in them. The counts are the same
// for everyone and come through the edge (`/api/polls`); the visitor's own votes come with their
// token (`/api/account/votes`).
import { readAnswer, type accountRequest } from "@platform/sekai-domain/account/supporter-api";
import type { createVoteCache } from "@platform/sekai-domain/account/kept-counts";
import {
  allMyVotesOf,
  myVotesOf,
  pollsOf,
  recounted,
  sameVotes,
  type MyVotes,
  type Poll,
  type Votes
} from "@platform/sekai-domain/account/polls";

/** How often the page asks for newer counts. */
export const COUNTS_CHECK_MS = 60_000;

type VoteDependencies = {
  readonly pollsUrl: string;
  readonly send: ReturnType<typeof accountRequest>;
  readonly supporter: { as<T>(ask: (token: string) => Promise<T>): Promise<T> };
  readonly cache: ReturnType<typeof createVoteCache>;
};

export class PollVotes {
  polls = $state.raw<readonly Poll[] | null>(null);
  mine = $state.raw<ReadonlyMap<string, MyVotes> | null>(null);
  mineFailed = $state(false);
  /** The level the visitor had when `mine` was read. */
  mineLevel = $state(0);
  /** Whose votes `mine` holds. */
  #sub: string | undefined;
  #level = 0;
  /** Goes up whenever the visitor's votes are asked for: only the last answer counts. */
  #turn = 0;
  #loading = false;
  /** Votes sent without an answer, as they were before: they may have arrived. */
  #lost: MyVotes | null = null;

  readonly #deps: VoteDependencies;

  constructor(polls: readonly Poll[] | null, deps: VoteDependencies) {
    this.#deps = deps;
    this.polls = polls;
  }

  /** Reads the counts again; a failure keeps the last ones. */
  async refresh(): Promise<void> {
    let polls: Poll[] | null = null;
    try {
      const response = await fetch(this.#deps.pollsUrl);
      if (response.ok) polls = pollsOf(await response.json());
    } catch {
      return;
    }
    if (polls) this.polls = this.#deps.cache.withKeptCounts(polls);
  }

  /** Keeps the counts fresh while the tab is visible. Returns the stop function. */
  start(): () => void {
    // Not before: the first render shows what the server rendered.
    if (this.polls) this.polls = this.#deps.cache.withKeptCounts(this.polls);
    let checkedAt = Date.now();
    const check = (): void => {
      // A timer can fire a little early.
      if (document.hidden || Date.now() - checkedAt < COUNTS_CHECK_MS - 1_000) return;
      checkedAt = Date.now();
      void this.refresh();
    };
    const timer = setInterval(check, COUNTS_CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }

  /** Reads the votes of who is signed in; signed out (no `sub`) there are none. */
  async loadMine(sub: string | undefined, level: number): Promise<void> {
    const turn = ++this.#turn;
    this.mineFailed = false;
    if (sub !== this.#sub) {
      this.mine = null;
      this.#lost = null;
    }
    this.#sub = sub;
    this.#level = level;
    this.#loading = sub !== undefined;
    if (sub === undefined) return;
    try {
      const mine = await this.#deps.supporter.as(async (token) =>
        readAnswer(await this.#deps.send(token, "votes"), allMyVotesOf)
      );
      if (turn === this.#turn) {
        this.mine = mine;
        this.mineLevel = level;
        const lost = this.#lost;
        this.#lost = null;
        if (lost) this.#recount(lost.id, lost.votes, mine.get(lost.id)?.votes ?? {});
      }
    } catch {
      if (turn === this.#turn) this.mineFailed = true;
    }
    if (turn === this.#turn) this.#loading = false;
  }

  /** Counts the visitor's votes in a poll as they are now, when they are other ones. */
  #recount(id: string, before: Votes, after: Votes): void {
    if (sameVotes(before, after)) return;
    this.polls =
      this.polls?.map((poll) => {
        if (poll.id !== id) return poll;
        const counted = recounted(poll, before, after);
        this.#deps.cache.keepCounts(counted);
        return counted;
      }) ?? null;
  }

  /** Replaces the visitor's votes in a poll. */
  async cast(id: string, votes: Votes): Promise<void> {
    const sub = this.#sub;
    const before = this.mine?.get(id)?.votes ?? {};
    let mine: MyVotes;
    try {
      mine = await this.#deps.supporter.as(async (token) =>
        readAnswer(
          await this.#deps.send(token, `votes/${encodeURIComponent(id)}`, "PUT", { votes }),
          myVotesOf
        )
      );
    } catch (error) {
      if (sub === this.#sub) this.#lost = { id, allowance: 0, votes: before };
      throw error;
    }
    if (sub !== this.#sub) return;
    this.#lost = null;
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- replaced as a whole
    this.mine = new Map([...(this.mine ?? []), [id, mine]]);
    this.#recount(id, before, mine.votes);
    // Its answer can be from before these votes.
    if (this.#loading) void this.loadMine(this.#sub, this.#level);
  }
}
