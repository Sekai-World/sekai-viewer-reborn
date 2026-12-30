import { isRegion, regions, type Region } from "@platform/sekai-domain";
import {
  pushSettingsFor,
  pushSupported,
  reminderKinds,
  syncPush,
  type PushDeps,
  type ReminderPrefs,
  type ReminderKind
} from "@platform/sekai-domain/push/subscription";
import { withBase } from "#classic/paths.js";
import english from "../i18n/en/common.json";

const storageKey = "classic.push.v1";
const scope = withBase("/push/");
export const characters = Array.from({ length: 26 }, (_, i) => i + 1);
type Choices = {
  regions: Region[];
  oshi: number[];
  switches: ReminderPrefs;
  liveReminders: string[];
  shows: Record<string, Region>;
};
function defaults(region: Region): Choices {
  return {
    regions: [region],
    oshi: [],
    liveReminders: [],
    shows: {},
    switches: { eventStart: false, eventEnd: false, birthday: false, oshiCard: false, live: false }
  };
}
export function readChoices(raw: string | null, region: Region): Choices {
  const value = defaults(region);
  if (!raw) return value;
  try {
    const saved = JSON.parse(raw) as Choices;
    const servers = regions.filter((r) => saved.regions.includes(r));
    const shows = Object.fromEntries(
      Object.entries(saved.shows ?? {}).filter(
        ([key, server]) =>
          saved.liveReminders.includes(key) &&
          isRegion(server) &&
          Number(key.split("@")[1]) > Date.now()
      )
    );
    return {
      shows,
      regions: servers.length ? servers : [region],
      oshi: characters.filter((id) => saved.oshi.includes(id)),
      switches: Object.fromEntries(
        reminderKinds.map((k) => [k, saved.switches[k] === true])
      ) as ReminderPrefs,
      liveReminders: saved.liveReminders
        .filter(
          (key) =>
            typeof key === "string" &&
            /^\d+@\d+$/.test(key) &&
            Number(key.split("@")[1]) > Date.now()
        )
        .slice(0, 200)
    };
  } catch {
    return value;
  }
}
// A dedicated registration keeps push independent of the root story cache. `ready`
// resolves to the registration controlling the current page, so wait on this one directly.
const deps: PushDeps = {
  fetch: (input, init) => fetch(typeof input === "string" ? withBase(input) : input, init),
  existing: async () => {
    const registration = await navigator.serviceWorker.getRegistration(scope);
    return registration?.scope === new URL(scope, location.origin).href ? registration : undefined;
  },
  ready: async () => {
    const registration = await navigator.serviceWorker.register(`${scope}worker.js`, {
      scope,
      updateViaCache: "none"
    });
    const worker = registration.active ?? registration.waiting ?? registration.installing;
    if (!worker) throw new Error("Missing push worker");
    if (worker.state !== "activated")
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => finish(false), 15000);
        function finish(ok: boolean) {
          clearTimeout(timer);
          worker?.removeEventListener("statechange", check);
          if (ok) resolve();
          else reject(new Error("Push worker inactive"));
        }
        function check() {
          if (worker?.state === "activated") finish(true);
          else if (worker?.state === "redundant") finish(false);
        }
        worker.addEventListener("statechange", check);
        check();
      });
    return registration;
  }
};
export class ClassicReminders {
  enabled = $state(false);
  supported = $state(false);
  choices = $state.raw(defaults("jp"));
  active = $derived(Object.values(this.choices.switches).some(Boolean));
  status = $state<"idle" | "denied" | "saving" | "failed" | "saved">("idle");
  start(region: Region) {
    this.enabled = true;
    this.supported = pushSupported();
    const reload = () => {
      try {
        this.choices = readChoices(localStorage.getItem(storageKey), region);
      } catch {
        this.status = "failed";
      }
    };
    reload();
    if (this.supported && this.active) {
      if (Notification.permission === "granted") void this.save(this.choices);
      else this.status = "denied";
    }
    const changed = (e: StorageEvent) => {
      if (e.key === storageKey) reload();
    };
    window.addEventListener("storage", changed);
    return () => {
      window.removeEventListener("storage", changed);
      this.enabled = false;
    };
  }
  async storeText(t: (key: string) => string) {
    try {
      const messages = Object.fromEntries(
        Object.keys(english)
          .filter((k) => k.startsWith("push.reminders.") || k.startsWith("push.character."))
          .map((k) => [k, t(k)])
      );
      const cache = await caches.open("classic-push");
      await cache.put(
        `${scope}text.json`,
        Response.json({ messages, region: this.choices.regions[0], shows: this.choices.shows })
      );
    } catch {
      /* The worker has bundled English strings. */
    }
  }
  retry = $state.raw<Choices | null>(null);
  async save(next: Choices) {
    if (!this.supported || this.status === "saving") return;
    this.status = "saving";
    this.retry = next;
    try {
      const settings = pushSettingsFor({ ...next, timeZone: undefined });
      if (
        settings &&
        Notification.permission !== "granted" &&
        (await Notification.requestPermission()) !== "granted"
      ) {
        this.status = "denied";
        return;
      }
      if (settings || this.active) await syncPush(settings, deps);
      this.choices = next;
      localStorage.setItem(storageKey, JSON.stringify(next));
      this.retry = null;
      this.status = "saved";
    } catch {
      this.status = "failed";
    } finally {
      if (this.retry) this.choices = { ...this.choices };
    }
  }
  toggle(kind: ReminderKind, on: boolean) {
    return this.save({ ...this.choices, switches: { ...this.choices.switches, [kind]: on } });
  }
  off() {
    return this.save({
      ...this.choices,
      switches: defaults("jp").switches,
      liveReminders: [],
      shows: {}
    });
  }
  show(key: string, region: Region) {
    const { liveReminders, switches } = this.choices;
    const remove = switches.live && liveReminders.includes(key);
    const shows = liveReminders.filter((k) => k !== key && Number(k.split("@")[1]) > Date.now());
    if (!remove) shows.push(key);
    return this.save({
      ...this.choices,
      liveReminders: shows,
      shows: Object.fromEntries(
        shows.map((k) => [k, k === key ? region : (this.choices.shows[k] ?? region)])
      ),
      switches: { ...switches, live: shows.length > 0 }
    });
  }
}
export const reminders = new ClassicReminders();
