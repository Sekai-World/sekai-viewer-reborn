// The account sync (DESIGN.md › Account): reads the account's document, works out the plan
// (`sync-doc.ts`) against what both held after the last sync (the base), applies it here and
// writes the account when it is behind, with the revision it read so a write from another device
// in between is never overwritten (409: read again).
// Framework-free; `account.svelte.ts` wires it to the stores and the page.
import {
  firstLink,
  parseSyncDoc,
  reconcile,
  toSyncDoc,
  type AccountCopy,
  type Entries,
  type SyncDoc
} from "./sync-doc.js";

export type Remote = { readonly doc: unknown; readonly revision: number };
/** `ok: false`: the account changed since it was read (409). */
export type PutResult = { readonly ok: boolean };

/** Neo's `/api/account/data`, which forwards to sekai-api's `/me/data`. */
export type SyncApi = {
  get(token: string, keepalive: boolean): Promise<Remote>;
  put(token: string, doc: SyncDoc, revision: number, keepalive: boolean): Promise<PutResult>;
};

/** What this device and the account `sub` both held after a sync. */
export type SyncBase = { readonly sub: string; readonly doc: SyncDoc };

/** This device's side: the stamped values, the base, and how to take the account's values. */
export type SyncSide = {
  entries(): Entries;
  /** The saved base, once `entries()` holds everything saved along with it. */
  readBase(): Promise<unknown>;
  /** Takes values and saves them with their base; false when they could not be saved. */
  apply(entries: Entries, base: SyncBase | null): Promise<boolean>;
  readonly settingKeys: readonly string[];
};

export type SyncStatus = "idle" | "syncing" | "synced" | "failed";

export type EngineDeps = {
  readonly api: SyncApi;
  readonly side: SyncSide;
  /** The account this device last synced with (`neo_sync`), so a new one is joined, not replaced. */
  readonly linked: { read(): string | null; write(sub: string | null): void };
  readonly sub: string;
  readonly token: () => Promise<string | null>;
  readonly now: () => number;
  /** A new document's ID. */
  readonly newId: () => string;
  /** Runs one sync at a time across this browser's tabs, which share the data and the base. */
  readonly exclusive: (run: () => Promise<void>) => Promise<void>;
  readonly onStatus: (status: SyncStatus, syncedAt: number | null) => void;
  readonly setTimer: (run: () => void, ms: number) => unknown;
  readonly clearTimer: (timer: unknown) => void;
};

/** A change is written this long after the last one in a row. */
export const PUSH_DELAY_MS = 2000;
/** A tab coming back reads the account again when its last sync is at least this old. */
export const REFRESH_AFTER_MS = 60_000;
/** Conflicts in a row before a sync gives up until the next change. */
const MAX_ATTEMPTS = 3;

/** A 401 from the API: the token was refused. */
export class Unauthorized extends Error {}

export class SyncEngine {
  readonly #deps: EngineDeps;
  #running: Promise<void> | null = null;
  #again = false;
  #timer: unknown = null;
  #lastRun = 0;
  #stopped = false;

  constructor(deps: EngineDeps) {
    this.#deps = deps;
  }

  /** Syncs now; a call during a sync runs once more after it. */
  run(keepalive = false): Promise<void> {
    if (this.#stopped) return Promise.resolve();
    if (this.#running) {
      this.#again = true;
      return this.#running;
    }
    this.#running = this.#loop(keepalive).finally(() => {
      this.#running = null;
    });
    return this.#running;
  }

  async #loop(keepalive: boolean): Promise<void> {
    do {
      this.#again = false;
      await this.#once(keepalive);
    } while (this.#again && !this.#stopped);
  }

  async #once(keepalive: boolean): Promise<void> {
    const deps = this.#deps;
    this.#lastRun = deps.now();
    deps.onStatus("syncing", null);
    try {
      const token = await deps.token();
      if (!token) {
        deps.onStatus("idle", null);
        return;
      }
      await deps.exclusive(() => this.#sync(token, keepalive));
    } catch {
      deps.onStatus("failed", null);
    }
  }

  async #sync(token: string, keepalive: boolean): Promise<void> {
    const deps = this.#deps;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      if (this.#stopped) return;
      const remote = await deps.api.get(token, keepalive);
      const written = await this.#exchange(token, remote, keepalive);
      if (this.#stopped) return;
      if (written) {
        deps.onStatus("synced", deps.now());
        return;
      }
    }
    deps.onStatus("failed", null);
  }

  /** Joins `remote` with this device and writes the account; false when it changed meanwhile. */
  async #exchange(token: string, remote: Remote, keepalive: boolean): Promise<boolean> {
    const { api, side, now, newId } = this.#deps;
    const account = parseSyncDoc(remote.doc, side.settingKeys);
    const base = this.#baseOf(await side.readBase(), account.id);
    if (this.#stopped) return false;
    // Nothing may wait between reading this device's values and taking the joined ones.
    const plan = base
      ? reconcile(base, side.entries(), account.entries)
      : firstLink(side.entries(), account.entries, now());
    // From here this device holds all of `remote`, so that is the base until the write is through.
    await this.#keep(plan.apply, account);
    if (!plan.push || this.#stopped) return true;
    const id = account.id ?? newId();
    const written = await api.put(token, toSyncDoc(id, plan.entries), remote.revision, keepalive);
    if (written.ok && !this.#stopped) await this.#keep({}, { id, entries: plan.entries });
    return written.ok;
  }

  /** The saved base, if it is of this account and of the copy the account still holds. */
  #baseOf(saved: unknown, id: string | null): Entries | null {
    const { linked, sub, side } = this.#deps;
    const { sub: owner, doc } = (saved ?? {}) as Partial<SyncBase>;
    if (id === null || owner !== sub || linked.read() !== sub) return null;
    const base = parseSyncDoc(doc, side.settingKeys);
    return base.id === id ? base.entries : null;
  }

  /**
   * Takes `values` with `copy` as the base. Without a saved base the next sync joins both sides
   * again, which loses nothing; an outdated one could take an addition for a removal.
   */
  async #keep(values: Entries, copy: AccountCopy): Promise<void> {
    const { linked, sub, side } = this.#deps;
    const base = copy.id === null ? null : { sub, doc: toSyncDoc(copy.id, copy.entries) };
    const saved = await side.apply(values, base);
    if (!this.#stopped) linked.write(saved && base ? sub : null);
  }

  /** A change here: written after `PUSH_DELAY_MS` without another. */
  changed(): void {
    if (this.#stopped) return;
    if (this.#timer !== null) this.#deps.clearTimer(this.#timer);
    this.#timer = this.#deps.setTimer(() => {
      this.#timer = null;
      void this.run();
    }, PUSH_DELAY_MS);
  }

  /** The tab is being hidden: a change still waiting goes now, with `keepalive`. */
  hidden(): void {
    if (this.#timer === null) return;
    this.#deps.clearTimer(this.#timer);
    this.#timer = null;
    void this.run(true);
  }

  /** The tab is visible again: reads the account when the last sync is old. */
  visible(): void {
    if (this.#deps.now() - this.#lastRun >= REFRESH_AFTER_MS) void this.run();
  }

  stop(): void {
    this.#stopped = true;
    if (this.#timer !== null) this.#deps.clearTimer(this.#timer);
    this.#timer = null;
  }
}

/** A request that takes longer fails, so it does not hold up the other tabs' syncs. */
const TIMEOUT_MS = 20_000;

/** The largest body sent with `keepalive` (browsers refuse more than 64 KiB in flight). */
const KEEPALIVE_MAX_BYTES = 60 * 1024;

const isRemote = (value: unknown): value is Remote =>
  typeof value === "object" &&
  value !== null &&
  "doc" in value &&
  Number.isInteger((value as { revision?: unknown }).revision);

/** The account document and revision in an answer of `/api/account/data`. */
const remoteOf = (body: unknown): Remote => {
  const record = (body ?? {}) as { data?: unknown; revision?: unknown };
  const remote = { doc: record.data ?? null, revision: record.revision };
  if (!isRemote(remote)) throw new Error("malformed account data");
  return remote;
};

/** The browser's client of Neo's `/api/account/data`. */
export const accountApi = (
  fetch: typeof globalThis.fetch,
  path = "/api/account/data"
): SyncApi => ({
  async get(token, keepalive) {
    const response = await fetch(path, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      keepalive
    });
    if (response.status === 401) throw new Unauthorized();
    if (!response.ok) throw new Error(`account data read failed: ${response.status}`);
    return remoteOf(await response.json());
  },
  async put(token, doc, revision, keepalive) {
    const body = JSON.stringify({ data: doc, revision });
    const response = await fetch(path, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json"
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      keepalive: keepalive && new TextEncoder().encode(body).byteLength <= KEEPALIVE_MAX_BYTES
    });
    if (response.status === 409) return { ok: false };
    if (response.status === 401) throw new Unauthorized();
    if (!response.ok) throw new Error(`account data write failed: ${response.status}`);
    return { ok: true };
  }
});
