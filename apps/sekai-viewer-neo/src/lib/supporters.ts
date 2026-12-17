// A tier of supporters on /support (read by `src/lib/server/patreon.ts`).
export type SupporterTier = {
  /** The tier's name; null for members paying outside any tier. */
  readonly title: string | null;
  readonly amountCents: number;
  readonly names: readonly string[];
};
