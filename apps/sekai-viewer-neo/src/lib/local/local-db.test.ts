import { afterEach, describe, expect, it, vi } from "vitest";
import {
  foldAccountRows,
  legacyRows,
  legacyStorageKey,
  LOCAL_DB_NAME,
  LOCAL_DB_VERSION,
  openLocalDb,
  readRows,
  writeRows,
  type LocalRow
} from "./local-db.js";

describe("foldAccountRows", () => {
  it("returns rows without account keys as they are, with nothing folded", () => {
    const rows = [row("oshi", [1]), row("accounts", { jp: { owned: [2] } })];
    expect(foldAccountRows(rows, "en", 99)).toEqual({ rows, folded: [] });
  });

  it("moves the old account rows into the server's account", () => {
    const { rows, folded } = foldAccountRows(
      [row("oshi", [1]), row("owned", [2, 3]), row("crystals", 10), row("clears", "junk")],
      "kr",
      99
    );
    expect(folded.sort()).toEqual(["clears", "crystals", "owned"]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual(row("oshi", [1]));
    expect(rows[1]).toMatchObject({ key: "accounts", updatedAt: 99 });
    expect(rows[1]?.value).toEqual({
      kr: { owned: [2, 3], ownedAddedAt: {}, cardDetails: {}, clears: {}, wanted: [], crystals: 10 }
    });
  });

  it("merges them with the accounts row that is already there", () => {
    const { rows, folded } = foldAccountRows(
      [
        row("owned", [2]),
        row("accounts", {
          jp: { owned: [7] },
          en: { owned: [1], crystals: 5 }
        })
      ],
      "en",
      99
    );
    expect(folded).toEqual(["owned"]);
    expect(rows).toHaveLength(1);
    const accounts = rows[0]?.value as Record<string, { owned: number[]; crystals: number }>;
    expect(accounts.jp?.owned).toEqual([7]);
    expect(accounts.en?.owned).toEqual([1, 2]);
    expect(accounts.en?.crystals).toBe(5);
  });
});

describe("local database", () => {
  it("reads what localStorage held before, skipping values that are not JSON", () => {
    const stored: Record<string, string> = {
      [legacyStorageKey("oshi")]: "[3,1]",
      [legacyStorageKey("owned")]: "{broken"
    };
    const storage = { getItem: (key: string) => stored[key] ?? null };
    expect(legacyRows(storage, ["oshi", "owned", "wanted"], 42)).toEqual([
      { key: "oshi", value: [3, 1], updatedAt: 42 }
    ]);
  });

  it("leaves out a key whose read throws", () => {
    const storage = {
      getItem: (key: string): string | null => {
        if (key === legacyStorageKey("owned")) throw new Error("blocked");
        return "[1]";
      }
    };
    expect(legacyRows(storage, ["owned", "oshi"], 7)).toEqual([
      { key: "oshi", value: [1], updatedAt: 7 }
    ]);
  });
});

// A just-enough IndexedDB: one database whose object stores keep rows by their `key`. Requests
// answer on a later tick, as the real ones do; `mode` picks how the next open or transaction goes.
type Handler = (() => void) | null;
type FakeRequest<T> = {
  result: T;
  error: Error | null;
  onsuccess: Handler;
  onerror: Handler;
};

class FakeStore {
  constructor(private rows: Map<string, LocalRow>) {}
  put(row: LocalRow): void {
    this.rows.set(row.key, structuredClone(row));
  }
  delete(key: string): void {
    this.rows.delete(key);
  }
  getAll(): FakeRequest<LocalRow[]> {
    const request: FakeRequest<LocalRow[]> = {
      result: [],
      error: null,
      onsuccess: null,
      onerror: null
    };
    setTimeout(() => {
      if (fake.readFails) {
        request.error = new Error("read failed");
        request.onerror?.();
      } else {
        request.result = [...this.rows.values()];
        request.onsuccess?.();
      }
    });
    return request;
  }
}

type FakeTransaction = {
  error: Error | null;
  oncomplete: Handler;
  onabort: Handler;
  onerror: Handler;
  objectStore: () => FakeStore;
};

type FakeOpenRequest = {
  result: unknown;
  transaction: { objectStore: () => FakeStore };
  onupgradeneeded: ((event: { oldVersion: number }) => void) | null;
  onsuccess: Handler;
  onerror: Handler;
  onblocked: Handler;
};

const fake = {
  version: 0,
  stores: new Map<string, Map<string, LocalRow>>(),
  readFails: false,
  txOutcome: "complete" as "complete" | "abort" | "error" | "abort-silent",
  openOutcome: "success" as "success" | "error" | "blocked" | "throw",
  upgrades: [] as number[],
  closed: 0,
  db: null as null | {
    onversionchange: Handler;
    close: () => void;
    transaction: (name: string) => FakeTransaction;
    createObjectStore: (name: string, options: { keyPath: string }) => void;
  },
  reset(): void {
    this.version = 0;
    this.stores = new Map();
    this.readFails = false;
    this.txOutcome = "complete";
    this.openOutcome = "success";
    this.upgrades = [];
    this.closed = 0;
    this.db = null;
  },
  open(name: string, version: number) {
    expect(name).toBe(LOCAL_DB_NAME);
    if (this.openOutcome === "throw") throw new Error("denied");
    const db = {
      onversionchange: null as Handler,
      close: () => {
        this.closed += 1;
      },
      createObjectStore: (store: string) => {
        this.stores.set(store, new Map());
      },
      transaction: (store: string): FakeTransaction => {
        const rows = this.stores.get(store);
        if (!rows) throw new Error("no such store");
        const transaction: FakeTransaction = {
          error: null,
          oncomplete: null,
          onabort: null,
          onerror: null,
          objectStore: () => new FakeStore(rows)
        };
        setTimeout(() => {
          if (this.txOutcome === "complete") transaction.oncomplete?.();
          else if (this.txOutcome === "abort") {
            transaction.error = new Error("quota");
            transaction.onabort?.();
          } else if (this.txOutcome === "abort-silent") transaction.onabort?.();
          else transaction.onerror?.();
        });
        return transaction;
      }
    };
    this.db = db;
    const request: FakeOpenRequest = {
      result: db,
      // The upgrade's own transaction: the store the database holds at that moment.
      transaction: {
        objectStore: () => new FakeStore(this.stores.get("data") ?? new Map())
      },
      onupgradeneeded: null,
      onsuccess: null,
      onerror: null,
      onblocked: null
    };
    setTimeout(() => {
      if (this.openOutcome === "error") return request.onerror?.();
      if (this.openOutcome === "blocked") return request.onblocked?.();
      if (this.version < version) {
        this.upgrades.push(this.version);
        request.onupgradeneeded?.({ oldVersion: this.version });
        this.version = version;
      }
      request.onsuccess?.();
    });
    return request;
  }
};

const row = (key: string, value: unknown, updatedAt = 1): LocalRow => ({
  key,
  value,
  updatedAt
});

afterEach(() => {
  vi.unstubAllGlobals();
  fake.reset();
});

describe("openLocalDb", () => {
  it("is null where there is no IndexedDB", async () => {
    vi.stubGlobal("indexedDB", undefined);
    expect(await openLocalDb("jp")).toBeNull();
  });

  it("is null where opening throws or fails", async () => {
    vi.stubGlobal("indexedDB", fake);
    for (const outcome of ["throw", "error"] as const) {
      fake.openOutcome = outcome;
      expect(await openLocalDb("jp")).toBeNull();
    }
  });

  it("waits while an older version blocks the upgrade, never falling back", async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal("indexedDB", fake);
      fake.openOutcome = "blocked";
      let settled = false;
      void openLocalDb("jp").then(() => (settled = true));
      await vi.runAllTimersAsync();
      expect(settled).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("creates the data store on the first open and does not upgrade again", async () => {
    vi.stubGlobal("indexedDB", fake);
    expect(LOCAL_DB_VERSION).toBe(2);
    expect(await openLocalDb("jp")).toBe(fake.db);
    expect(fake.upgrades).toEqual([0]);
    expect(fake.stores.has("data")).toBe(true);
    await openLocalDb("jp");
    expect(fake.upgrades).toEqual([0]);
  });

  it("moves a version 1 database's account rows into the server it is opened for", async () => {
    vi.stubGlobal("indexedDB", fake);
    fake.version = 1;
    fake.stores.set(
      "data",
      new Map<string, LocalRow>(
        [
          row("oshi", [3]),
          row("owned", [4, 5]),
          row("wanted", [6]),
          row("crystals", 80),
          row("accounts", { jp: { owned: [1] } })
        ].map((each) => [each.key, each])
      )
    );
    const db = (await openLocalDb("en")) as unknown as IDBDatabase;
    expect(fake.upgrades).toEqual([1]);
    // The upgrade's own requests answer a tick later.
    await new Promise((resolve) => setTimeout(resolve, 5));
    const rows = await readRows(db);
    expect(rows.map((each) => each.key).sort()).toEqual(["accounts", "oshi"]);
    const accounts = rows.find((each) => each.key === "accounts")?.value as Record<
      string,
      Record<string, unknown>
    >;
    expect(accounts.jp?.owned).toEqual([1]);
    expect(accounts.en).toMatchObject({ owned: [4, 5], wanted: [6], crystals: 80 });
  });

  it("leaves a version 1 database without account rows as it is", async () => {
    vi.stubGlobal("indexedDB", fake);
    fake.version = 1;
    fake.stores.set("data", new Map([["oshi", row("oshi", [3])]]));
    const db = (await openLocalDb("en")) as unknown as IDBDatabase;
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(await readRows(db)).toEqual([row("oshi", [3])]);
  });

  it("closes when another tab wants a newer version", async () => {
    vi.stubGlobal("indexedDB", fake);
    await openLocalDb("jp");
    expect(fake.closed).toBe(0);
    fake.db?.onversionchange?.();
    expect(fake.closed).toBe(1);
  });
});

describe("rows", () => {
  it("are written in one transaction and read back", async () => {
    vi.stubGlobal("indexedDB", fake);
    const db = (await openLocalDb("jp")) as unknown as IDBDatabase;
    await writeRows(db, [row("oshi", [1, 2]), row("owned", [9], 5)]);
    await writeRows(db, [row("oshi", [3], 8)]);
    const rows = await readRows(db);
    expect(rows).toEqual([row("oshi", [3], 8), row("owned", [9], 5)]);
  });

  it("report a failed read", async () => {
    vi.stubGlobal("indexedDB", fake);
    const db = (await openLocalDb("jp")) as unknown as IDBDatabase;
    fake.readFails = true;
    await expect(readRows(db)).rejects.toThrow("read failed");
  });

  it("report a write that aborts or fails", async () => {
    vi.stubGlobal("indexedDB", fake);
    const db = (await openLocalDb("jp")) as unknown as IDBDatabase;
    fake.txOutcome = "abort";
    await expect(writeRows(db, [row("oshi", [1])])).rejects.toThrow("quota");
    fake.txOutcome = "abort-silent";
    await expect(writeRows(db, [row("oshi", [1])])).rejects.toThrow("aborted");
    fake.txOutcome = "error";
    await expect(writeRows(db, [row("oshi", [1])])).rejects.toThrow("failed");
  });
});
