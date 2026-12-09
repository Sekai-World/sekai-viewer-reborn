import { getCurrentEventTiming } from "#lib/domain/current-event-stage.js";

type ScheduledEvent = {
  startAt: string | number | null;
  endAt: string | number | null;
};

/**
 * The "ongoing first" list order: ongoing items first, then the rest, each group in its
 * original order. Event, gacha, and virtual live lists use it, and previous/next on their
 * detail pages orders newly loaded items the same way.
 */
export const orderOngoingFirst = <T>(items: readonly T[], isOngoing: (item: T) => boolean): T[] => {
  const ongoing: T[] = [];
  const rest: T[] = [];
  for (const item of items) (isOngoing(item) ? ongoing : rest).push(item);
  return [...ongoing, ...rest];
};

/** Whether the event is running at `nowMs`; the chip uses the same rule. */
export const isEventOngoing = (item: ScheduledEvent, nowMs: number): boolean =>
  getCurrentEventTiming(item.startAt, item.endAt, nowMs).phase === "ongoing";

/** Running events first, each group in its original order. */
export const orderEventsOngoingFirst = <T extends ScheduledEvent>(
  items: readonly T[],
  nowMs: number
): T[] => orderOngoingFirst(items, (item) => isEventOngoing(item, nowMs));
