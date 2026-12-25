import { createVoteCache } from "@platform/sekai-domain/account/kept-counts";
export const { keepCounts, withKeptCounts } = createVoteCache("neo_vote_counts");
