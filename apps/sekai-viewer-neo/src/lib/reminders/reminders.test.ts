import { describe, expect, it } from "vitest";
import { defaultPrefs } from "#lib/prefs/prefs.js";
import {
  dueReminders,
  EVENT_END_LEAD_MS,
  GRACE_MS,
  nextReminderAt,
  plannedReminders,
  pruneShown,
  SHOWN_TTL_MS,
  zonedMidnight,
  type ReminderInput,
  type Schedule
} from "./reminders.js";

const HOUR = 3_600_000;
// 2026-12-16 12:00 UTC.
const now = Date.UTC(2026, 11, 16, 12);

const schedule: Schedule = {
  region: "jp",
  at: now,
  events: [
    { id: 230, name: "Current event", startAt: now - 5 * 24 * HOUR, endAt: now + 3 * HOUR },
    { id: 229, name: "Past event", startAt: now - 12 * 24 * HOUR, endAt: now - 4 * 24 * HOUR }
  ],
  cards: [
    {
      id: 1510,
      prefix: "Next card",
      characterId: 17,
      rarity: "rarity_4",
      attr: "cool",
      assetBundleName: null,
      releaseAt: now + 2 * HOUR
    },
    {
      id: 1509,
      prefix: "Other card",
      characterId: 1,
      rarity: "rarity_4",
      attr: "cute",
      assetBundleName: null,
      releaseAt: now + 2 * HOUR
    },
    {
      id: 1500,
      prefix: "Old card",
      characterId: 17,
      rarity: "rarity_3",
      attr: "pure",
      assetBundleName: null,
      releaseAt: now - 10 * 24 * HOUR
    }
  ],
  lives: [{ id: 300, name: "Live show", shows: [now + 6 * HOUR] }],
  birthdays: [
    { characterId: 17, month: 2, day: 10 },
    { characterId: 1, month: 12, day: 17 }
  ]
};

const input = (overrides: Partial<ReminderInput> = {}): ReminderInput => ({
  switches: { eventEnd: true, birthday: true, oshiCard: true, live: true },
  region: "jp",
  viewed: [{ kind: "event", href: "/event/jp/230?tab=rank", title: "Current event", at: now }],
  oshi: [17],
  liveReminders: [`300@${now + 6 * HOUR}`],
  schedule,
  timeZone: "Asia/Tokyo",
  ...overrides
});

describe("reminders", () => {
  it("reminds an hour before the end of the events the visitor viewed", () => {
    const [reminder] = plannedReminders(
      input({ switches: { ...defaultPrefs.reminders, birthday: false } }),
      now
    );
    expect(reminder).toMatchObject({
      key: "event-end:jp:230",
      kind: "eventEnd",
      at: now + 3 * HOUR - EVENT_END_LEAD_MS,
      href: "/event/jp/230",
      name: "Current event"
    });
    // Not viewed, viewed on another server, or switched off: no reminder.
    expect(plannedReminders(input({ viewed: [] }), now).some((r) => r.kind === "eventEnd")).toBe(
      false
    );
    expect(
      plannedReminders(
        input({ viewed: [{ kind: "event", href: "/event/tw/230", title: "", at: now }] }),
        now
      ).some((r) => r.kind === "eventEnd")
    ).toBe(false);
  });

  it("reminds an oshi's birthday at midnight in the chosen time zone, this year or next", () => {
    const birthday = plannedReminders(input(), now).find((r) => r.kind === "birthday");
    // 17 (Kanade) on February 10: midnight JST is 15:00 UTC the day before.
    expect(birthday).toMatchObject({
      key: "birthday:17:2027",
      at: Date.UTC(2027, 1, 9, 15),
      href: "/characters?c=17",
      characterId: 17
    });
    const ichika = plannedReminders(input({ oshi: [1] }), now).find((r) => r.kind === "birthday");
    expect(ichika?.at).toBe(Date.UTC(2026, 11, 16, 15));
    expect(ichika?.key).toBe("birthday:1:2026");
  });

  it("computes midnight in a zone with daylight saving", () => {
    expect(zonedMidnight(2026, 7, 1, "America/Los_Angeles")).toBe(Date.UTC(2026, 6, 1, 7));
    expect(zonedMidnight(2026, 12, 1, "America/Los_Angeles")).toBe(Date.UTC(2026, 11, 1, 8));
    expect(zonedMidnight(2026, 12, 1, undefined)).toBe(new Date(2026, 11, 1).getTime());
  });

  it("reminds new cards of the oshi when they come out", () => {
    const cards = plannedReminders(input(), now).filter((r) => r.kind === "oshiCard");
    expect(cards).toEqual([
      expect.objectContaining({
        key: "oshi-card:jp:1510",
        at: now + 2 * HOUR,
        href: "/card/jp/1510",
        name: "Next card"
      })
    ]);
  });

  it("reminds the virtual live shows the visitor asked for", () => {
    const live = plannedReminders(input(), now).find((r) => r.kind === "live");
    expect(live).toMatchObject({
      key: `live:300@${now + 6 * HOUR}`,
      at: now + 6 * HOUR,
      href: "/live/jp/300",
      name: "Live show"
    });
    // Without the schedule the show still reminds, unnamed.
    const unnamed = plannedReminders(input({ schedule: null }), now);
    expect(unnamed).toEqual([expect.objectContaining({ kind: "live", name: null })]);
  });

  it("plans nothing for switches that are off", () => {
    const off = { eventEnd: false, birthday: false, oshiCard: false, live: false };
    expect(plannedReminders(input({ switches: off }), now)).toEqual([]);
  });

  it("shows a reminder once when its time comes, within the grace", () => {
    const planned = plannedReminders(input(), now);
    const eventEnd = now + 2 * HOUR;
    expect(nextReminderAt(planned, now)).toBe(eventEnd);
    expect(dueReminders(planned, now, new Set())).toEqual([]);
    const due = dueReminders(planned, eventEnd + 1_000, new Set());
    expect(due.map((r) => r.key).sort()).toEqual(["event-end:jp:230", "oshi-card:jp:1510"]);
    expect(dueReminders(planned, eventEnd + 1_000, new Set(["event-end:jp:230"]))).toHaveLength(1);
    expect(dueReminders(planned, eventEnd + GRACE_MS, new Set())).toEqual([]);
  });

  it("keeps shown keys for a while, then forgets them", () => {
    expect(pruneShown({ a: now, b: now - SHOWN_TTL_MS, c: "x" }, now)).toEqual({ a: now });
    expect(pruneShown(null, now)).toEqual({});
    expect(pruneShown([1], now)).toEqual({});
  });
});
