import { runInNewContext } from "node:vm";
import { afterEach, expect, it, vi } from "vitest";
import { ClassicReminders, readChoices } from "./state.svelte.js";
import { GET as worker } from "../../routes/push/worker.js/+server.js";
import { GET } from "../../routes/api/push/key/+server.js";
import { PUT, DELETE } from "../../routes/api/push/subscription/+server.js";
const env = vi.hoisted(() => ({ SEKAI_API_BASE_URL: "https://api.test/api/", PUSH_API_KEY: "" }));
vi.mock("$app/env/private", () => env);
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  env.PUSH_API_KEY = "";
});

it("keeps the proxy off without credentials and rejects cross-origin changes", async () => {
  const fetch = vi.fn();
  const url = new URL("https://classic.test/api/push/subscription");
  const result = await GET({ fetch } as never);
  expect(result.status).toBe(503);
  expect(result.headers.get("cache-control")).toBe("private, no-store");
  env.PUSH_API_KEY = "server-only";
  for (const handler of [PUT, DELETE])
    expect(
      (
        await handler({
          fetch,
          url,
          request: new Request(url, { headers: { origin: "https://other.test" } })
        } as never)
      ).status
    ).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockResolvedValue(new Response(null, { status: 204 }));
  const request = new Request(url, {
    method: "PUT",
    headers: { origin: url.origin, "content-type": "application/json" },
    body: "{}"
  });
  expect((await PUT({ fetch, url, request } as never)).status).toBe(204);
  expect(fetch).toHaveBeenCalledWith(
    "https://api.test/push/subscriptions",
    expect.objectContaining({
      headers: { "content-type": "application/json", "x-push-key": "server-only" }
    })
  );
});

it("starts off, filters corrupt choices and drops past shows", () => {
  const prefs = readChoices("invalid", "en");
  expect(prefs.regions).toEqual(["en"]);
  expect(Object.values(prefs.switches).some(Boolean)).toBe(false);
  expect(
    readChoices(
      JSON.stringify({ ...prefs, oshi: [0, 1, 1, 27], regions: ["bad"], liveReminders: ["1@2"] }),
      "tw"
    )
  ).toMatchObject({ oshi: [1], regions: ["tw"], liveReminders: [] });
});

it("only prompts on opt-in, uses the scoped worker, and unsubscribes after the last choice", async () => {
  const requestPermission = vi.fn().mockResolvedValueOnce("denied").mockResolvedValue("granted");
  const subscription = {
    endpoint: "https://push.test/a",
    toJSON: () => ({ endpoint: "https://push.test/a" }),
    unsubscribe: vi.fn()
  };
  const subscribe = vi.fn().mockResolvedValue(subscription);
  const registration = {
    scope: new URL("/classic/push/", location.origin).href,
    active: { state: "activated" },
    pushManager: {
      getSubscription: vi.fn().mockResolvedValueOnce(null).mockResolvedValue(subscription),
      subscribe
    }
  };
  const register = vi.fn().mockResolvedValue(registration);
  vi.stubGlobal("navigator", {
    serviceWorker: { register, getRegistration: async () => registration }
  });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "default", requestPermission });
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ publicKey: "BAEC" }))
    .mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  const push = new ClassicReminders();
  const stop = push.start("tw");
  expect(requestPermission).not.toHaveBeenCalled();
  await push.toggle("eventStart", true);
  expect(push.status).toBe("denied");
  expect(push.active).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
  const key = `7@${Date.now() + 3600000}`;
  await push.show(key, "en");
  expect(push.status).toBe("saved");
  expect(register).toHaveBeenCalledWith(
    "/classic/push/worker.js",
    expect.objectContaining({ scope: "/classic/push/" })
  );
  expect(fetch.mock.calls[0]?.[0]).toBe("/classic/api/push/key");
  expect(JSON.parse(fetch.mock.calls[1]?.[1].body).settings).toMatchObject({
    liveReminders: [key],
    regions: ["tw"],
    switches: { live: true }
  });
  await push.show(key, "en");
  expect(push.active).toBe(false);
  expect(subscription.unsubscribe).toHaveBeenCalledOnce();
  stop();
});

it("renders all five notifications and only opens Classic paths under the site base", async () => {
  const source = await (await worker({} as never)).text();
  const listeners = new Map<string, (event: unknown) => void>();
  const showNotification = vi.fn();
  const openWindow = vi.fn();
  const self = {
    registration: { scope: "https://viewer.test/skin/push/", showNotification },
    clients: { openWindow },
    addEventListener: (k: string, fn: (event: unknown) => void) => listeners.set(k, fn)
  };
  runInNewContext(source, { self, URL });
  async function dispatch(type: string, fields: object) {
    let work: Promise<void> | undefined;
    listeners.get(type)?.({ ...fields, waitUntil: (p: Promise<void>) => (work = p) });
    await work;
  }
  for (const [kind, path, expected] of [
    ["eventStart", "event/jp/1", "event/jp/1"],
    ["eventEnd", "event/tw/2", "event/tw/2"],
    ["birthday", "characters?c=1", "character/jp/1"],
    ["oshiCard", "card/en/3", "card/en/3"],
    ["live", "live/kr/4", "virtual-live/kr/4"]
  ] as const) {
    await dispatch("push", {
      data: { json: () => ({ v: 1, key: kind, kind, href: `/${path}`, characterId: 1 }) }
    });
    const call = showNotification.mock.calls.at(-1);
    expect(call?.[0]).toBeTruthy();
    expect(call?.[1].data.href).toBe(expected);
    await dispatch("notificationclick", { notification: { close: vi.fn(), data: call?.[1].data } });
    expect(openWindow).toHaveBeenLastCalledWith(`https://viewer.test/skin/${expected}`);
  }
  await dispatch("notificationclick", {
    notification: { close: vi.fn(), data: { href: "//evil.test/" } }
  });
  expect(openWindow).toHaveBeenCalledTimes(5);
});

it("waits for activation, retries a rejected save and never removes the root worker subscription", async () => {
  const installing = Object.assign(new EventTarget(), { state: "installing" });
  const subscribe = vi
    .fn()
    .mockResolvedValue({ toJSON: () => ({ endpoint: "https://push.test/a" }) });
  const root = vi.fn();
  const register = vi.fn(async () => ({
    installing,
    pushManager: { getSubscription: async () => null, subscribe }
  }));
  vi.stubGlobal("navigator", {
    serviceWorker: {
      register,
      getRegistration: async () => ({
        scope: location.origin + "/",
        pushManager: { getSubscription: root }
      })
    }
  });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "granted" });
  const fetch = vi.fn(async (url: string) =>
    url.endsWith("key") ? Response.json({ publicKey: "BAEC" }) : new Response(null, { status: 204 })
  );
  vi.stubGlobal("fetch", fetch);
  const push = new ClassicReminders();
  const stop = push.start("en");
  const save = push.toggle("birthday", true);
  await vi.waitFor(() => expect(register).toHaveBeenCalledOnce());
  expect(subscribe).not.toHaveBeenCalled();
  installing.state = "redundant";
  installing.dispatchEvent(new Event("statechange"));
  await save;
  expect(push.status).toBe("failed");
  expect(push.active).toBe(false);
  installing.state = "activating";
  const retry = push.save(push.retry!);
  await vi.waitFor(() => expect(register).toHaveBeenCalledTimes(2));
  installing.state = "activated";
  installing.dispatchEvent(new Event("statechange"));
  await retry;
  expect(push.active).toBe(true);
  expect(subscribe).toHaveBeenCalledOnce();
  await push.off();
  expect(root).not.toHaveBeenCalled();
  expect(push.active).toBe(false);
  stop();
});

it("restores preferences without prompting and stores localized text and show destinations", async () => {
  const key = `7@${Date.now() + 3600000}`;
  const prefs = readChoices(null, "en");
  const saved = {
    ...prefs,
    switches: { ...prefs.switches, live: true },
    liveReminders: [key],
    shows: { [key]: "tw" }
  };
  localStorage.setItem("classic.push.v1", JSON.stringify(saved));
  const requestPermission = vi.fn();
  vi.stubGlobal("Notification", { permission: "denied", requestPermission });
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("navigator", { serviceWorker: {} });
  const push = new ClassicReminders();
  const stop = push.start("jp");
  expect(push.status).toBe("denied");
  expect(requestPermission).not.toHaveBeenCalled();
  const put = vi.fn();
  vi.stubGlobal("caches", { open: async () => ({ put }) });
  await push.storeText((k) => `translated:${k}`);
  expect(put.mock.calls[0]?.[0]).toBe("/classic/push/text.json");
  expect(await put.mock.calls[0]?.[1].json()).toMatchObject({
    region: "en",
    shows: { [key]: "tw" },
    messages: { "push.character.1": "translated:push.character.1" }
  });
  localStorage.removeItem("classic.push.v1");
  window.dispatchEvent(new StorageEvent("storage", { key: "classic.push.v1" }));
  expect(push.active).toBe(false);
  stop();
});
