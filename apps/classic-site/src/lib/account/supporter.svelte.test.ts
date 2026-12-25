// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountRequest } from "./supporter-api.js";

const locale = vi.hoisted(() => ({ active: "ja-JP" }));

vi.mock("#classic/i18n/runtime.js", () => ({
  getActivatedClassicLocale: () => locale.active
}));
vi.mock("#classic/i18n/locales.js", () => ({
  toRebornLocale: (value: string) => value
}));
vi.mock("#classic/i18n/visitor.js", () => ({
  resolveVisitorClassicLocale: () => "en"
}));

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<typeof import("$app/env/public")>())
}));

const jwt = (claims: Record<string, unknown>): string =>
  `e30.${btoa(JSON.stringify(claims))}.signature`;
const FIXED_NOW = Date.parse("2026-12-25T12:00:00.000Z");
let until: string;
let entitlements: { level: number; until: string; adFree: { until: null }; sources: string[] };
let ticket: { id: string; level: number; days: number; expiresAt: string; hasCode: boolean };

const fresh = async () => {
  vi.resetModules();
  return import("./supporter.svelte.js");
};

let fetch: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.spyOn(Date, "now").mockReturnValue(FIXED_NOW);
  until = new Date(FIXED_NOW + 31 * 24 * 60 * 60_000).toISOString();
  entitlements = { level: 2, until, adFree: { until: null }, sources: ["patreon"] };
  ticket = { id: "ticket-1", level: 2, days: 31, expiresAt: until, hasCode: false };
  localStorage.clear();
  sessionStorage.clear();
  fetch = vi.fn(async (input: string) => {
    if (input.endsWith("/entitlements")) return Response.json(entitlements);
    if (input.endsWith("/tickets")) return Response.json({ tickets: [ticket] });
    if (input.endsWith("/tickets/ticket-1/code")) return Response.json({ code: "7K3M-9QXA" });
    if (input.endsWith("/tickets/ticket-1/use"))
      return Response.json({ ...entitlements, level: 3 });
    if (input.endsWith("/links/patreon")) return Response.json(entitlements);
    if (input.endsWith("/links")) return Response.json({ available: ["patreon"], links: [] });
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const who = () => ({ sub: "user-1", token: async () => jwt({ sub: "user-1" }) });

describe("Classic supporter account paths", () => {
  it("loads, creates and uses tickets through the configured base path", async () => {
    const { supporter } = await fresh();
    supporter.follow(who());
    await vi.waitFor(() => expect(supporter.entitlementsResolved).toBe(true));
    await supporter.loadTickets();
    expect(supporter.tickets?.map((each) => each.id)).toEqual(["ticket-1"]);
    await expect(supporter.ticketCode("ticket-1")).resolves.toBe("7K3M-9QXA");
    await supporter.useTicket("ticket-1");
    expect(supporter.level).toBe(3);
    expect(
      fetch.mock.calls.some(([input]) => input === "/classic/api/account/tickets/ticket-1/code")
    ).toBe(true);
    expect(
      fetch.mock.calls.some(([input]) => input === "/classic/api/account/tickets/ticket-1/use")
    ).toBe(true);
  });

  it("keeps saved entitlements guarded until the current read succeeds", async () => {
    localStorage.setItem(
      "classic_entitlements",
      JSON.stringify({ sub: "user-1", ...entitlements })
    );
    let finishRead: ((response: Response) => void) | undefined;
    fetch.mockImplementation(
      async () =>
        new Promise<Response>((resolve) => {
          finishRead = resolve;
        })
    );
    const { supporter } = await fresh();
    supporter.follow(who());

    expect(supporter.level).toBe(2);
    expect(supporter.entitlementsResolved).toBe(false);
    expect(supporter.entitlementsFailed).toBe(false);
    await vi.waitFor(() => expect(finishRead).toBeTypeOf("function"));
    finishRead?.(new Response(null, { status: 503 }));
    await vi.waitFor(() => expect(supporter.entitlementsFailed).toBe(true));
    expect(supporter.entitlementsResolved).toBe(false);
  });

  it("uses base-aware Patreon callback URLs and returns to a safe saved path", async () => {
    sessionStorage.setItem("classic_link_from", "/classic/settings");
    const { supporter } = await fresh();
    supporter.follow(who());
    await vi.waitFor(() => expect(supporter.entitlementsResolved).toBe(true));
    await expect(
      supporter.finishPatreon(new URLSearchParams("code=code&state=state"))
    ).resolves.toBe("/classic/settings");
    const call = fetch.mock.calls.find(([input]) => input === "/classic/api/account/links/patreon");
    expect(call).toBeDefined();
    expect(JSON.parse((call?.[1] as RequestInit).body as string)).toMatchObject({
      code: "code",
      state: "state",
      redirectUri: `${window.location.origin}/classic/link/patreon`
    });
    expect(sessionStorage.getItem("classic_link_from")).toBeNull();
  });

  it("falls back to My support for a return URL outside Classic", async () => {
    sessionStorage.setItem("classic_link_from", "//other.example");
    const { supporter } = await fresh();
    await expect(supporter.finishPatreon(new URLSearchParams("error=access_denied"))).resolves.toBe(
      "/classic/settings#my-support"
    );
  });

  it("sends the active Classic locale with authenticated supporter codes", async () => {
    locale.active = "ja-JP";
    const { supporter } = await fresh();
    supporter.follow(who());
    await vi.waitFor(() => expect(supporter.entitlementsResolved).toBe(true));

    await supporter.sendCode("kofi", "miku@example.test");

    const call = fetch.mock.calls.at(-1);
    expect(call?.[0]).toBe("/classic/api/account/links/kofi/start");
    expect((call?.[1] as RequestInit).headers).toMatchObject({
      authorization: "Bearer e30.eyJzdWIiOiJ1c2VyLTEifQ==.signature"
    });
    expect(JSON.parse((call?.[1] as RequestInit).body as string).language).toBe("ja");
  });

  it("gives authenticated vote requests Classic's API base by default", async () => {
    const request = accountRequest((...args) => globalThis.fetch(...args));
    await request("vote-token", "votes/private");

    const [url, init] = fetch.mock.calls.at(-1) ?? [];
    expect(url).toBe("/classic/api/account/votes/private");
    expect((init as RequestInit | undefined)?.headers).toEqual({
      authorization: "Bearer vote-token"
    });
  });

  it("ignores an entitlement response that finishes after the account changes", async () => {
    let finishFirstRead: ((response: Response) => void) | undefined;
    let entitlementReads = 0;
    fetch.mockImplementation(async (input: string) => {
      if (input.endsWith("/entitlements") && entitlementReads++ === 0) {
        return new Promise<Response>((resolve) => {
          finishFirstRead = resolve;
        });
      }
      return Response.json({ level: 0, until: null, adFree: { until: null }, sources: [] });
    });
    const { supporter } = await fresh();
    supporter.follow(who());
    await vi.waitFor(() => expect(finishFirstRead).toBeTypeOf("function"));

    supporter.follow({ sub: "user-2", token: async () => jwt({ sub: "user-2" }) });
    await vi.waitFor(() => expect(supporter.entitlementsResolved).toBe(true));
    expect(supporter.entitlements?.level).toBe(0);

    finishFirstRead?.(Response.json({ level: 3, until, adFree: { until }, sources: ["patreon"] }));
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(supporter.entitlements?.level).toBe(0);
    expect(JSON.parse(localStorage.getItem("classic_entitlements") ?? "null").sub).toBe("user-2");
  });
});
