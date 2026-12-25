// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ issuer: "https://auth.test/realms/r", client: "classic" }));

vi.mock("$app/env", () => ({ browser: true, dev: false }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<typeof import("$app/env/public")>()),
  get PUBLIC_OIDC_ISSUER_URL() {
    return env.issuer;
  },
  get PUBLIC_OIDC_CLIENT_ID() {
    return env.client;
  }
}));

const jwt = (claims: Record<string, unknown>): string =>
  `e30.${btoa(JSON.stringify(claims))}.signature`;

const fresh = async () => {
  vi.resetModules();
  return import("./account.svelte.js");
};

const signIn = (): void => {
  localStorage.setItem(
    "classic_auth",
    JSON.stringify({
      refreshToken: "refresh",
      refreshExpiresAt: null,
      idToken: jwt({ sub: "user-1" }),
      profile: { sub: "user-1", name: "Miku" },
      signInId: "signin-1"
    })
  );
};

let fetch: ReturnType<typeof vi.fn>;
const listeners: Array<{
  target: EventTarget;
  type: string;
  listener: EventListenerOrEventListenerObject;
  options?: boolean | AddEventListenerOptions;
}> = [];

const trackListeners = (target: EventTarget): void => {
  const add = target.addEventListener.bind(target);
  vi.spyOn(target, "addEventListener").mockImplementation((type, listener, options) => {
    if (listener && (type === "storage" || type === "visibilitychange")) {
      listeners.push({ target, type, listener, options });
    }
    add(type, listener, options);
  });
};

beforeEach(() => {
  trackListeners(window);
  trackListeners(document);
  env.issuer = "https://auth.test/realms/r";
  env.client = "classic";
  localStorage.clear();
  sessionStorage.clear();
  document.documentElement.removeAttribute("data-ad-free");
  fetch = vi.fn(async (input: string) => {
    if (input.endsWith("/token")) {
      return Response.json({ access_token: "access", expires_in: 300, refresh_token: "refresh-2" });
    }
    return Response.json({ level: 0, until: null, adFree: { until: null }, sources: [] });
  });
  vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
  for (const { target, type, listener, options } of listeners.splice(0)) {
    target.removeEventListener(type, listener, options);
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("Classic account startup", () => {
  it("returns to the current Classic URL after sign-in and clears a local session", async () => {
    signIn();
    const { account } = await fresh();
    const { Session } = await import("@platform/sekai-domain/account/session");
    const login = vi.spyOn(Session.prototype, "signIn").mockResolvedValue(undefined);
    await account.start();
    expect(account.profile?.sub).toBe("user-1");
    account.forget();
    expect(localStorage.getItem("classic_auth")).toBeNull();
    expect(account.profile).toBeNull();
    expect(account.adsAllowed).toBe(true);
    account.signIn();
    expect(login).toHaveBeenCalledWith(window.location.href, expect.any(String));
    account.signOut();
    expect(account.profile).toBeNull();
  });

  it("keeps ads disabled until startup, then allows a guest", async () => {
    const { account } = await fresh();
    expect(account.adsAllowed).toBe(false);
    await account.start();
    expect(account.enabled).toBe(true);
    expect(account.profile).toBeNull();
    expect(account.adsAllowed).toBe(true);
  });

  it("keeps ads off for unresolved or failed signed-in entitlements", async () => {
    signIn();
    fetch.mockImplementation(async (input: string) => {
      if (input.endsWith("/token")) {
        return Response.json({
          access_token: "access",
          expires_in: 300,
          refresh_token: "refresh-2"
        });
      }
      return new Response(null, { status: 503 });
    });
    const { account } = await fresh();
    const { supporter } = await import("./supporter.svelte.js");
    await account.start();
    expect(account.profile?.sub).toBe("user-1");
    expect(account.adsAllowed).toBe(false);
    await vi.waitFor(() => expect(supporter.entitlementsFailed).toBe(true));
    expect(account.adsAllowed).toBe(false);
    expect(fetch.mock.calls.some(([input]) => input === "/classic/api/account/entitlements")).toBe(
      true
    );

    fetch.mockImplementation(async (input: string) => {
      if (input.endsWith("/token")) {
        return Response.json({
          access_token: "access-2",
          expires_in: 300,
          refresh_token: "refresh-3"
        });
      }
      return Response.json({ level: 0, until: null, adFree: { until: null }, sources: [] });
    });
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.waitFor(() => expect(supporter.entitlementsResolved).toBe(true));
    expect(account.adsAllowed).toBe(true);
  });

  it("allows ads after a definitive no-ad-free answer and follows a cross-tab sign-out", async () => {
    signIn();
    const { account } = await fresh();
    await account.start();
    await vi.waitFor(() => expect(account.adsAllowed).toBe(true));
    localStorage.removeItem("classic_auth");
    window.dispatchEvent(new StorageEvent("storage", { key: "classic_auth" }));
    expect(account.profile).toBeNull();
    expect(account.adsAllowed).toBe(true);
  });

  it("reacts when a signed-in ad-free entitlement expires", async () => {
    vi.useFakeTimers({
      now: new Date("2026-12-25T12:00:00.000Z"),
      toFake: ["Date", "setTimeout", "clearTimeout"]
    });
    signIn();
    const until = new Date(Date.now() + 30_000).toISOString();
    fetch.mockImplementation(async (input: string) => {
      if (input.endsWith("/token")) {
        return Response.json({
          access_token: "access",
          expires_in: 300,
          refresh_token: "refresh-2"
        });
      }
      return Response.json({ level: 2, until, adFree: { until }, sources: ["patreon"] });
    });
    const { account } = await fresh();
    await account.start();
    for (let attempt = 0; attempt < 20; attempt += 1) await Promise.resolve();
    expect(account.adsAllowed).toBe(false);
    expect(document.documentElement.hasAttribute("data-ad-free")).toBe(true);
    await vi.advanceTimersByTimeAsync(30_001);
    expect(account.adsAllowed).toBe(true);
    expect(document.documentElement.hasAttribute("data-ad-free")).toBe(false);
  });

  it("rechecks an expired entitlement when visible and keeps ads off while refreshing", async () => {
    const now = new Date("2026-12-25T12:00:00.000Z");
    vi.useFakeTimers({ now, toFake: ["Date", "setTimeout", "clearTimeout"] });
    signIn();
    const expiresAt = new Date(now.getTime() + 30_000).toISOString();
    let entitlementReads = 0;
    let finishRefresh: ((response: Response) => void) | undefined;
    fetch.mockImplementation(async (input: string) => {
      if (input.endsWith("/token")) {
        return Response.json({
          access_token: "access",
          expires_in: 300,
          refresh_token: "refresh-2"
        });
      }
      entitlementReads += 1;
      if (entitlementReads === 1) {
        return Response.json({
          level: 2,
          until: expiresAt,
          adFree: { until: expiresAt },
          sources: ["patreon"]
        });
      }
      return new Promise<Response>((resolve) => {
        finishRefresh = resolve;
      });
    });
    const { account } = await fresh();
    const { supporter } = await import("./supporter.svelte.js");
    await account.start();
    await vi.waitFor(() => expect(supporter.entitlementsResolved).toBe(true));
    expect(account.adsAllowed).toBe(false);

    await vi.advanceTimersByTimeAsync(30_001);
    expect(account.adsAllowed).toBe(true);
    vi.setSystemTime(new Date(now.getTime() + 6 * 60_000));
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    for (let attempt = 0; attempt < 30; attempt += 1) await Promise.resolve();

    expect(entitlementReads).toBe(2);
    expect(supporter.entitlementsResolved).toBe(false);
    expect(account.adsAllowed).toBe(false);
    finishRefresh?.(
      Response.json({
        level: 2,
        until: new Date(Date.now() + 60 * 60_000).toISOString(),
        adFree: { until: new Date(Date.now() + 60 * 60_000).toISOString() },
        sources: ["patreon"]
      })
    );
    await vi.waitFor(() => expect(supporter.entitlementsResolved).toBe(true));
    expect(account.adsAllowed).toBe(false);
    expect(document.documentElement.hasAttribute("data-ad-free")).toBe(true);
  });

  it("refreshes a stale non-supporter without toggling the ad-free document flag", async () => {
    const now = new Date("2026-12-25T12:00:00.000Z");
    vi.useFakeTimers({ now, toFake: ["Date", "setTimeout", "clearTimeout"] });
    signIn();
    let entitlementReads = 0;
    let finishRefresh: ((response: Response) => void) | undefined;
    fetch.mockImplementation(async (input: string) => {
      if (input.endsWith("/token")) {
        return Response.json({
          access_token: "access",
          expires_in: 300,
          refresh_token: "refresh-2"
        });
      }
      entitlementReads += 1;
      if (entitlementReads === 1) {
        return Response.json({ level: 0, until: null, adFree: { until: null }, sources: [] });
      }
      return new Promise<Response>((resolve) => {
        finishRefresh = resolve;
      });
    });
    const { account } = await fresh();
    const { supporter } = await import("./supporter.svelte.js");
    await account.start();
    await vi.waitFor(() => expect(supporter.entitlementsResolved).toBe(true));
    expect(account.adsAllowed).toBe(true);
    const previous = supporter.entitlements;
    const observer = new MutationObserver(() => {});
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-ad-free"]
    });

    vi.setSystemTime(new Date(now.getTime() + 6 * 60_000));
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    for (let attempt = 0; attempt < 30; attempt += 1) await Promise.resolve();

    expect(entitlementReads).toBe(2);
    expect(supporter.entitlementsResolved).toBe(true);
    expect(account.adsAllowed).toBe(true);
    expect(document.documentElement.hasAttribute("data-ad-free")).toBe(false);
    expect(observer.takeRecords()).toHaveLength(0);

    finishRefresh?.(Response.json({ level: 0, until: null, adFree: { until: null }, sources: [] }));
    await vi.waitFor(() => expect(supporter.entitlements).not.toBe(previous));
    expect(account.adsAllowed).toBe(true);
    expect(observer.takeRecords()).toHaveLength(0);
    observer.disconnect();
  });

  it("revalidates cross-tab supporter entitlement changes", async () => {
    signIn();
    const { account } = await fresh();
    const { supporter } = await import("./supporter.svelte.js");
    await account.start();
    await vi.waitFor(() => expect(supporter.entitlementsResolved).toBe(true));
    expect(account.adsAllowed).toBe(true);

    const until = new Date(Date.now() + 60_000).toISOString();
    fetch.mockImplementation(async (input: string) => {
      if (input.endsWith("/token")) {
        return Response.json({
          access_token: "access-2",
          expires_in: 300,
          refresh_token: "refresh-3"
        });
      }
      return Response.json({ level: 2, until, adFree: { until }, sources: ["patreon"] });
    });
    window.dispatchEvent(new StorageEvent("storage", { key: "classic_entitlements" }));
    await vi.waitFor(() => expect(supporter.entitlementsResolved).toBe(true));

    expect(account.adsAllowed).toBe(false);
    expect(document.documentElement.hasAttribute("data-ad-free")).toBe(true);
  });

  it("treats a deployment without OIDC as an initialized guest", async () => {
    env.client = "";
    const { account } = await fresh();
    await account.start();
    expect(account.enabled).toBe(false);
    account.signIn();
    account.openPasskeys();
    account.forget();
    account.signOut();
    expect(account.adsAllowed).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
});
