import type { Poll } from "@platform/sekai-domain/account/polls";
import { PollVotes as SharedPollVotes } from "@platform/supporter-state/votes";
import { accountRequest } from "#classic/account/supporter-api.js";
import { supporter } from "#classic/account/supporter.svelte.js";
import { withBase } from "#classic/paths.js";
import * as cache from "./kept-counts.js";

export { COUNTS_CHECK_MS } from "@platform/supporter-state/votes";

const send = accountRequest((...args) => globalThis.fetch(...args));

export class PollVotes extends SharedPollVotes {
  constructor(polls: readonly Poll[] | null) {
    super(polls, { pollsUrl: withBase("/api/polls"), send, supporter, cache });
  }
}
