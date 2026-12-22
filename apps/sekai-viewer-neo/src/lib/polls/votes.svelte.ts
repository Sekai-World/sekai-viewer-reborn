// The polls of /vote and the visitor's votes in them (DESIGN.md › Vote). The counts are the same
// for everyone and come through the edge (`/api/polls`); the visitor's own votes come with their
// token (`/api/account/votes`).
import { accountRequest, readAnswer } from "#lib/account/supporter-api.js";
import { supporter } from "#lib/account/supporter.svelte.js";
import {
  allMyVotesOf,
  myVotesOf,
  pollsOf,
  recounted,
  type MyVotes,
  type Poll,
  type Votes
} from "./polls.js";

/** How often the page asks for newer counts. */
export const COUNTS_CHECK_MS = 60_000;
/** The edge may answer with counts this old: until then they can lack votes just cast. */
const COUNTS_AGE_MS = 100_000;

const send = accountRequest((...args) => globalThis.fetch(...args));

export class PollVotes {
  polls = $state.raw<readonly Poll[] | null>(null);
  mine = $state.raw<ReadonlyMap<string, MyVotes> | null>(null);
  mineFailed = $state(false);
  /** Goes up whenever the visitor's votes are asked for or change: only the last answer counts. */
  #turn = 0;
  #castAt = -Infinity;

  constructor(polls: readonly Poll[] | null) {
    this.polls = polls;
  }

  /** Reads the counts again; a failure keeps the last ones. */
  async refresh(): Promise<void> {
    let polls: Poll[] | null = null;
    try {
      const response = await fetch("/api/polls");
      if (response.ok) polls = pollsOf(await response.json());
    } catch {
      return;
    }
    if (polls && Date.now() - this.#castAt >= COUNTS_AGE_MS) this.polls = polls;
  }

  /** Keeps the counts fresh while the tab is visible. Returns the stop function. */
  start(): () => void {
    let checkedAt = Date.now();
    const check = (): void => {
      if (document.hidden || Date.now() - checkedAt < COUNTS_CHECK_MS) return;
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

  /** Reads the visitor's votes; signed out there are none. */
  async loadMine(signedIn = true): Promise<void> {
    const turn = ++this.#turn;
    this.mineFailed = false;
    if (!signedIn) {
      this.mine = null;
      return;
    }
    try {
      const mine = await supporter.as(async (token) =>
        readAnswer(await send(token, "votes"), allMyVotesOf)
      );
      if (turn === this.#turn) this.mine = mine;
    } catch {
      if (turn === this.#turn) this.mineFailed = true;
    }
  }

  /** Replaces the visitor's votes in a poll. */
  async cast(id: string, votes: Votes): Promise<void> {
    const mine = await supporter.as(async (token) =>
      readAnswer(await send(token, `votes/${id}`, "PUT", { votes }), myVotesOf)
    );
    const before = this.mine?.get(id)?.votes ?? {};
    this.#turn += 1;
    this.#castAt = Date.now();
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- replaced as a whole
    this.mine = new Map([...(this.mine ?? []), [id, mine]]);
    this.polls =
      this.polls?.map((poll) => (poll.id === id ? recounted(poll, before, mine.votes) : poll)) ??
      null;
  }
}
