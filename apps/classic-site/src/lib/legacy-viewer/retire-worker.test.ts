import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { GET } from "../../routes/service-worker.js/+server.js";

type Handler = (event: { waitUntil: (work: Promise<unknown>) => void }) => void;

/** Runs the served script as a browser would, and fires its events. */
const startWorker = async (cacheNames: () => Promise<string[]>) => {
  const response = await GET({} as Parameters<typeof GET>[0]);
  const calls: string[] = [];
  const handlers = new Map<string, Handler>();
  const page = {
    url: "https://sekai.best/card/1",
    navigate: vi.fn(async (url: string) => void calls.push(`navigate ${url}`))
  };
  const self = {
    addEventListener: (type: string, handler: Handler) => handlers.set(type, handler),
    skipWaiting: async () => void calls.push("skipWaiting"),
    clients: { claim: async () => void calls.push("claim"), matchAll: async () => [page] },
    registration: { unregister: async () => void calls.push("unregister") }
  };
  const caches = {
    keys: cacheNames,
    delete: async (name: string) => void calls.push(`delete ${name}`)
  };
  runInNewContext(await response.text(), { self, caches });
  const fire = async (type: string) => {
    const work: Promise<unknown>[] = [];
    handlers.get(type)?.({ waitUntil: (promise) => work.push(promise) });
    await Promise.all(work);
  };
  return { response, calls, handlers, fire };
};

describe("/service-worker.js", () => {
  it("is a script no cache keeps", async () => {
    const { response } = await startWorker(async () => []);
    expect(response.headers.get("content-type")).toContain("text/javascript");
    expect(response.headers.get("cache-control")).toBe("no-cache");
  });

  it("replaces the old worker without waiting for its pages to close", async () => {
    const { calls, fire } = await startWorker(async () => []);
    await fire("install");
    expect(calls).toEqual(["skipWaiting"]);
  });

  it("drops the old caches and the registration, then reloads the open pages", async () => {
    const { calls, fire, handlers } = await startWorker(async () => [
      "workbox-precache-v2-https://sekai.best/",
      "sekaiResImages",
      "story-assets-v1"
    ]);
    await fire("activate");
    expect(calls).toEqual([
      "claim",
      "delete workbox-precache-v2-https://sekai.best/",
      "delete sekaiResImages",
      "unregister",
      "navigate https://sekai.best/card/1"
    ]);
    expect(handlers.has("fetch")).toBe(false);
  });

  it("still lets the visitor through when the caches cannot be read", async () => {
    const { calls, fire } = await startWorker(async () => Promise.reject(new Error("blocked")));
    await fire("activate");
    expect(calls).toEqual(["claim", "unregister", "navigate https://sekai.best/card/1"]);
  });
});
