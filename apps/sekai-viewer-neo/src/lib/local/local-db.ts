// Where the visitor's local data lives: IndexedDB `neo_local`, one row per LocalData key with the
// time it last changed. The database version is the schema version: raise it, and add a step to
// `upgrade`, when the rows change shape. Before IndexedDB the data was in localStorage
// (`neo_local_<key>`); the first load moves it over (`legacyRows`).
import type { Region } from "@platform/sekai-domain";
import { accountKeys, parseAccount, parseStored, withAccount } from "./local-data.js";

export const LOCAL_DB_NAME = "neo_local";
/**
 * The schema version. 1: the store `data`, rows `{ key, value, updatedAt }`. 2: one account per
 * server in the row `accounts`; version 1's rows `owned`, `cardDetails`… move into the account of
 * the server chosen when the database is upgraded (`foldAccountRows`).
 */
export const LOCAL_DB_VERSION = 2;
const STORE = "data";

/** A stored row; `key` is a LocalData key, or an account key of a version 1 row. */
export type LocalRow = {
  readonly key: string;
  readonly value: unknown;
  readonly updatedAt: number;
};

export const legacyStorageKey = (key: string): string => `neo_local_${key}`;

/**
 * `rows` with the account rows of before servers (`owned`, `cardDetails`…) moved into `region`'s
 * account in the `accounts` row, and the keys those rows had. Rows without them come back as
 * they are, with no keys.
 */
export const foldAccountRows = (
  rows: readonly LocalRow[],
  region: Region,
  now: number
): { rows: LocalRow[]; folded: string[] } => {
  const isAccountRow = (row: LocalRow): boolean =>
    (accountKeys as readonly string[]).includes(row.key);
  const old = rows.filter(isAccountRow);
  if (old.length === 0) return { rows: [...rows], folded: [] };
  const fields = Object.fromEntries(old.map((row) => [row.key, row.value]));
  const stored = rows.find((row) => row.key === "accounts");
  const accounts = withAccount(
    parseStored("accounts", stored?.value),
    region,
    parseAccount(fields)
  );
  return {
    rows: [
      ...rows.filter((row) => !isAccountRow(row) && row.key !== "accounts"),
      { key: "accounts", value: accounts, updatedAt: now }
    ],
    folded: old.map((row) => row.key)
  };
};

/**
 * The rows localStorage held before IndexedDB, read raw (`parseStored` checks them later). A
 * value that is not JSON is left out.
 */
export const legacyRows = (
  storage: Pick<Storage, "getItem">,
  keys: readonly string[],
  now: number
): LocalRow[] =>
  keys.flatMap((key) => {
    try {
      const raw = storage.getItem(legacyStorageKey(key));
      return raw === null ? [] : [{ key, value: JSON.parse(raw) as unknown, updatedAt: now }];
    } catch {
      return [];
    }
  });

const upgrade = (
  db: IDBDatabase,
  transaction: IDBTransaction | null,
  from: number,
  region: Region
): void => {
  if (from < 1) db.createObjectStore(STORE, { keyPath: "key" });
  if (from >= 1 && from < 2 && transaction) {
    // Within the upgrade's own transaction, so nothing reads the old shape in between.
    const store = transaction.objectStore(STORE);
    const read = store.getAll();
    read.onsuccess = () => {
      const { rows, folded } = foldAccountRows(read.result as LocalRow[], region, Date.now());
      for (const key of folded) store.delete(key);
      const accounts = rows.find((row) => row.key === "accounts");
      if (folded.length > 0 && accounts) store.put(accounts);
    };
  }
};

const committed = (transaction: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("aborted"));
    transaction.onerror = () => reject(transaction.error ?? new Error("failed"));
  });

/**
 * Opens the database, or null where IndexedDB is missing or refused (some private modes).
 * `region` is the server an upgrade from version 1 gives the account rows to.
 */
export const openLocalDb = (region: Region): Promise<IDBDatabase | null> =>
  new Promise((resolve) => {
    if (typeof indexedDB === "undefined") return resolve(null);
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(LOCAL_DB_NAME, LOCAL_DB_VERSION);
    } catch {
      return resolve(null);
    }
    request.onupgradeneeded = (event) =>
      upgrade(request.result, request.transaction, event.oldVersion, region);
    request.onsuccess = () => {
      const db = request.result;
      // Another tab's newer version takes over: close so its upgrade can run.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => resolve(null);
    // Blocked: a tab still holds an older version. It closes on `versionchange`, and the upgrade
    // then runs and `success` follows; falling back to localStorage here would split the data.
    request.onblocked = () => {};
  });

export const readRows = (db: IDBDatabase): Promise<LocalRow[]> =>
  new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as LocalRow[]);
    request.onerror = () => reject(request.error ?? new Error("failed"));
  });

/** Writes rows in one transaction; resolves once it is committed. */
export const writeRows = (db: IDBDatabase, rows: readonly LocalRow[]): Promise<void> => {
  const transaction = db.transaction(STORE, "readwrite");
  const store = transaction.objectStore(STORE);
  for (const row of rows) store.put(row);
  return committed(transaction);
};
