import { createVoteCache } from "@platform/sekai-domain/account/kept-counts";
export const { keepCounts, withKeptCounts } = createVoteCache("classic_vote_counts");
