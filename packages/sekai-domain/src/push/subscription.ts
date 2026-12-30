import type { Region } from "../regions.js";
export const reminderKinds = ["eventStart", "eventEnd", "birthday", "oshiCard", "live"] as const;
export type ReminderKind = (typeof reminderKinds)[number];
export type ReminderPrefs = Readonly<Record<ReminderKind, boolean>>;
/** What sekai-api plans a subscription's reminders from. */
export type PushSettings = {
  readonly regions: readonly Region[];
  readonly switches: ReminderPrefs;
  readonly oshi: readonly number[];
  readonly liveReminders: readonly string[];
  readonly timeZone: string | null;
};

/** Whether this browser can receive push messages (iPhone Safari only from the Home Screen). */
export const pushSupported = (scope: typeof globalThis = globalThis): boolean =>
  typeof scope.Notification !== "undefined" &&
  typeof scope.navigator !== "undefined" &&
  "serviceWorker" in scope.navigator &&
  typeof scope.PushManager !== "undefined";

/** The settings to send, or null when no reminder is on (the subscription is removed). */
export const pushSettingsFor = (input: {
  readonly switches: ReminderPrefs;
  readonly regions: readonly Region[];
  readonly oshi: readonly number[];
  readonly liveReminders: readonly string[];
  readonly timeZone: string | undefined;
}): PushSettings | null =>
  Object.values(input.switches).some(Boolean)
    ? {
        regions: [...input.regions],
        switches: { ...input.switches },
        oshi: [...input.oshi],
        liveReminders: [...input.liveReminders],
        timeZone: input.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? null
      }
    : null;

/** A base64url VAPID key as the bytes `PushManager.subscribe` takes. */
export const keyBytes = (base64url: string): Uint8Array<ArrayBuffer> => {
  const base64 = base64url.replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

const sameBytes = (a: ArrayBuffer | null | undefined, b: Uint8Array): boolean => {
  if (!a || a.byteLength !== b.byteLength) return false;
  const bytes = new Uint8Array(a);
  return bytes.every((byte, index) => byte === b[index]);
};

export type PushDeps = {
  readonly fetch: typeof globalThis.fetch;
  /** Registers the service worker and resolves once it is active. */
  readonly ready: () => Promise<ServiceWorkerRegistration>;
  /** The registration if there is one, without registering. */
  readonly existing: () => Promise<ServiceWorkerRegistration | undefined>;
};

const send = async (deps: PushDeps, method: "PUT" | "DELETE", body: unknown): Promise<void> => {
  const response = await deps.fetch("/api/push/subscription", {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error(`push ${method} ${response.status}`);
};

/**
 * Makes the server hold `settings` for this browser's subscription, subscribing first when
 * needed; with null, removes the subscription. Rejects when the browser or the server fails.
 */
export const syncPush = async (
  settings: PushSettings | null,
  deps: PushDeps
): Promise<"saved" | "removed" | "none"> => {
  if (settings === null) {
    const subscription = await (await deps.existing())?.pushManager.getSubscription();
    if (!subscription) return "none";
    await send(deps, "DELETE", { endpoint: subscription.endpoint });
    await subscription.unsubscribe();
    return "removed";
  }
  const keyResponse = await deps.fetch("/api/push/key", {
    headers: { accept: "application/json" }
  });
  if (!keyResponse.ok) throw new Error(`push key ${keyResponse.status}`);
  const { publicKey } = (await keyResponse.json()) as { publicKey?: unknown };
  if (typeof publicKey !== "string" || publicKey === "") throw new Error("push key missing");
  const key = keyBytes(publicKey);
  const registration = await deps.ready();
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameBytes(subscription.options.applicationServerKey, key)) {
    // The server's key changed: a subscription made for the old one can't be sent to.
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: key
  });
  await send(deps, "PUT", { subscription: subscription.toJSON(), settings });
  return "saved";
};

/**
 * Sends the settings a short while after they last changed, one call at a time; the same
 * settings are sent once per page load (so a subscription the server dropped comes back).
 */
export class PushSyncer {
  readonly #deps: PushDeps;
  readonly #onResult: (ok: boolean) => void;
  readonly #delayMs: number;
  #sent: string | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #chain: Promise<void> = Promise.resolve();

  constructor(deps: PushDeps, onResult: (ok: boolean) => void, delayMs = 800) {
    this.#deps = deps;
    this.#onResult = onResult;
    this.#delayMs = delayMs;
  }

  /** Sends `settings` (null: removes the subscription) once they have stayed put. */
  request(settings: PushSettings | null): void {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#chain = this.#chain.then(() => this.#run(settings));
    }, this.#delayMs);
  }

  /** Resolves when every send so far has finished (tests). */
  settled(): Promise<void> {
    return this.#chain;
  }

  stop(): void {
    clearTimeout(this.#timer);
  }

  async #run(settings: PushSettings | null): Promise<void> {
    const body = JSON.stringify(settings);
    if (body === this.#sent) return;
    try {
      await syncPush(settings, this.#deps);
      this.#sent = body;
      this.#onResult(true);
    } catch {
      this.#onResult(false);
    }
  }
}
