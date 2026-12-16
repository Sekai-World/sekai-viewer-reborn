// The browser reminders (settings › Time and reminders), run by the root layout while a tab of
// the site is open. There is no push server: a reminder whose time comes while no tab is open
// is shown when one opens within `GRACE_MS`, else skipped. Every reminder is shown once across
// reloads and tabs (its key is kept in localStorage, claimed under a Web Lock when the browser
// has them), and the notification's tag makes the system replace a double.

import { characterName } from "#lib/content-labels.js";
import type { NeoText } from "#lib/i18n/runtime.js";
import { openHref } from "#lib/layers/controller.js";
import { local } from "#lib/local/local-store.svelte.js";
import { navigate } from "#lib/navigate.js";
import { timeZoneFor, reminderKinds } from "#lib/prefs/prefs.js";
import { prefs } from "#lib/prefs/prefs.svelte.js";
import {
  dueReminders,
  plannedReminders,
  pruneShown,
  type Reminder,
  type Schedule
} from "./reminders.js";

const SHOWN_STORAGE_KEY = "neo_reminders_shown";
/** How often due reminders are looked for. */
const TICK_MS = 20_000;
/** How long a fetched schedule is used before it is fetched again. */
const SCHEDULE_TTL_MS = 30 * 60_000;

const readShown = (now: number): Record<string, number> => {
  try {
    return pruneShown(JSON.parse(localStorage.getItem(SHOWN_STORAGE_KEY) ?? "{}"), now);
  } catch {
    return {};
  }
};

/** Marks `key` shown; false when this or another tab showed it already. */
const claim = async (key: string, now: number): Promise<boolean> => {
  const attempt = (): boolean => {
    const shown = readShown(now);
    if (key in shown) return false;
    shown[key] = now;
    try {
      localStorage.setItem(SHOWN_STORAGE_KEY, JSON.stringify(shown));
    } catch {
      // Storage blocked: the notification's tag still keeps doubles apart.
    }
    return true;
  };
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request("neo-reminders", attempt);
  }
  return attempt();
};

const notificationText = (text: NeoText, reminder: Reminder): { title: string; body: string } => {
  const character = characterName(text, reminder.characterId);
  switch (reminder.kind) {
    case "eventEnd":
      return {
        title: text.t("reminders.eventEnd.title"),
        body: text.f("reminders.eventEnd.body", { name: reminder.name ?? "" })
      };
    case "birthday":
      return {
        title: text.f("reminders.birthday.title", { name: character }),
        body: text.f("reminders.birthday.body", { name: character })
      };
    case "oshiCard":
      return {
        title: text.f("reminders.oshiCard.title", { name: character }),
        body: text.f("reminders.oshiCard.body", { card: reminder.name ?? "" })
      };
    case "live":
      return {
        title: text.t("reminders.live.title"),
        body: reminder.name ?? text.t("reminders.live.bodyUnnamed")
      };
  }
};

const show = (text: NeoText, reminder: Reminder): void => {
  const { title, body } = notificationText(text, reminder);
  const notification = new Notification(title, { body, tag: reminder.key, icon: "/favicon.svg" });
  notification.onclick = () => {
    window.focus();
    notification.close();
    if (!openHref(reminder.href)) navigate(reminder.href);
  };
};

/**
 * Starts looking for due reminders; returns the function that stops it. `text` is read when a
 * notification is shown, so it follows the interface language.
 */
export const startReminders = (text: () => NeoText): (() => void) => {
  let schedule: Schedule | null = null;
  let fetchedAt = 0;
  let fetching: Promise<void> | null = null;

  const refreshSchedule = (region: string, now: number): Promise<void> => {
    if (schedule?.region === region && now - fetchedAt < SCHEDULE_TTL_MS) {
      return Promise.resolve();
    }
    fetching ??= fetch(`/api/schedule/${region}`, { headers: { accept: "application/json" } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        schedule = (await response.json()) as Schedule;
        fetchedAt = now;
      })
      .catch(() => {
        // Tried again on a later tick.
        fetchedAt = now - SCHEDULE_TTL_MS + 5 * 60_000;
      })
      .finally(() => {
        fetching = null;
      });
    return fetching;
  };

  let running = false;
  const tick = async (): Promise<void> => {
    const switches = prefs.current.reminders;
    if (
      running ||
      !local.loaded ||
      typeof Notification === "undefined" ||
      Notification.permission !== "granted" ||
      !reminderKinds.some((kind) => switches[kind])
    ) {
      return;
    }
    running = true;
    try {
      const region = prefs.current.region;
      await refreshSchedule(region, Date.now());
      const now = Date.now();
      const planned = plannedReminders(
        {
          switches,
          region,
          viewed: local.data.viewed,
          oshi: local.data.oshi,
          liveReminders: local.data.reminders,
          schedule: schedule?.region === region ? schedule : null,
          timeZone: timeZoneFor(prefs.current)
        },
        now
      );
      for (const reminder of dueReminders(planned, now, new Set(Object.keys(readShown(now))))) {
        if (await claim(reminder.key, now)) show(text(), reminder);
      }
    } finally {
      running = false;
    }
  };

  const run = (): void => void tick();
  const onVisible = (): void => {
    if (document.visibilityState === "visible") run();
  };
  const timer = window.setInterval(run, TICK_MS);
  document.addEventListener("visibilitychange", onVisible);
  run();
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
};
