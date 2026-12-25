import type { Poll } from "@platform/sekai-domain/account/polls";
import { PollVotes as SharedPollVotes } from "@platform/supporter-state/votes";
import { accountRequest } from "#lib/account/supporter-api.js";
import { supporter } from "#lib/account/supporter.svelte.js";
import * as cache from "./kept-counts.js";

export { COUNTS_CHECK_MS } from "@platform/supporter-state/votes";

const send = accountRequest((...args) => globalThis.fetch(...args));

export class PollVotes extends SharedPollVotes {
  constructor(polls: readonly Poll[] | null) {
    super(polls, { pollsUrl: "/api/polls", send, supporter, cache });
  }
}
