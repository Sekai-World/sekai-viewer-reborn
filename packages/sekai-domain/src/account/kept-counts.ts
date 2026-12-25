// The counts of polls the visitor just voted in. The edge may answer with counts from before those
// votes for a while (`ranking` tier), also after a reload or another visit to /vote: until then the
// page shows these. They live in this tab's sessionStorage and hold nothing but counts.
import { obj } from "../values.js";
import type { Poll } from "./polls.js";

/** The edge's answers are at most 90 s old. */
export const COUNTS_AGE_MS = 100_000;

type Kept = { readonly at: number; readonly votes: Readonly<Record<string, unknown>> };

export function createVoteCache(key: string) {
  const read = (): Readonly<Record<string, Kept>> => {
    try {
      const now = Date.now();
      const entries = Object.entries(obj(JSON.parse(sessionStorage.getItem(key) ?? "null")) ?? {});
      return Object.fromEntries(
        entries.flatMap(([id, value]) => {
          const { at, votes } = obj(value) ?? {};
          const counts = obj(votes);
          const fresh = typeof at === "number" && at <= now && now - at < COUNTS_AGE_MS;
          return fresh && counts ? [[id, { at, votes: counts }]] : [];
        })
      );
    } catch {
      return {};
    }
  };

  const keepCounts = (poll: Poll): void => {
    const votes = Object.fromEntries(poll.options.map((option) => [option.id, option.votes]));
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ ...read(), [poll.id]: { at: Date.now(), votes } })
      );
    } catch {
      // Without storage the counts catch up by themselves.
    }
  };

  /** `polls` with the counts kept here where those are newer. */
  const withKeptCounts = (polls: readonly Poll[]): readonly Poll[] => {
    const kept = read();
    return polls.map((poll) => {
      const votes = kept[poll.id]?.votes;
      if (!votes) return poll;
      const options = poll.options.map((option) => {
        const count = votes[option.id];
        return typeof count === "number" ? { ...option, votes: count } : option;
      });
      return { ...poll, options };
    });
  };

  return { keepCounts, withKeptCounts };
}
