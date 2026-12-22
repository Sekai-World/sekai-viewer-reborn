// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const account = vi.hoisted(() => ({
  enabled: true,
  profile: null as { sub: string } | null,
  signIn: vi.fn()
}));
vi.mock("#lib/account/account.svelte.js", () => ({ account }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({ locale: "en", t: (key: string) => key, f: (key: string) => key })
}));
window.matchMedia = vi.fn(() => ({ matches: false, addEventListener: vi.fn() })) as never;
const { supporter } = await import("#lib/account/supporter.svelte.js");
const { default: AdminView } = await import("./AdminView.svelte");

const at = "2026-12-22T00:00:00.000Z";
const ticket = (id: string, more: object = {}) => ({
  id,
  source: "kofi",
  level: 2,
  days: 31,
  state: "unused",
  createdAt: at,
  until: "2027-12-22T00:00:00.000Z",
  sentAt: null,
  hasCode: false,
  ...more
});

type Answer = { status?: number; body: unknown };
let answers: Record<string, Answer>;
const fetch = vi.fn(async (url: string, init: RequestInit) => {
  const path = url.replace("/api/account/", "");
  const { status = 200, body } = answers[path] ?? { status: 502, body: {} };
  void init;
  return new Response(JSON.stringify(body), { status });
});
const sent = (path: string): unknown[] =>
  fetch.mock.calls
    .filter(([url]) => url === `/api/account/admin/${path}`)
    .map(([, init]) => (init.body ? JSON.parse(init.body as string) : null));

beforeEach(() => {
  answers = {
    "admin/tickets/undelivered": { body: { tickets: [] } },
    "admin/actions": { body: { actions: [] } }
  };
  fetch.mockClear();
  vi.stubGlobal("fetch", fetch);
  account.profile = { sub: "u1" };
  supporter.follow({ sub: "u1", token: async () => "t" });
});
afterEach(() => {
  cleanup();
  supporter.leave();
  vi.unstubAllGlobals();
});

const button = (name: string) => screen.findByRole("button", { name });
const press = async (name: string): Promise<void> =>
  void (await fireEvent.click(await button(name)));

describe("the admin page", () => {
  it("offers to sign in, and tells anyone without the role that it is for admins", async () => {
    account.profile = null;
    render(AdminView);
    await button("account.signIn");
    cleanup();

    account.profile = { sub: "u1" };
    answers["admin/tickets/undelivered"] = { status: 403, body: { code: "NOT_ADMIN" } };
    render(AdminView);
    expect(await screen.findByText("admin.notAdmin")).toBeTruthy();
    expect(screen.queryByText("admin.newTicket")).toBeNull();
  });

  it("asks again after a failure", async () => {
    const good = answers["admin/tickets/undelivered"];
    answers["admin/tickets/undelivered"] = { status: 502, body: {} };
    render(AdminView);
    const retry = await button("support.link.retry");
    answers["admin/tickets/undelivered"] = good;
    await fireEvent.click(retry);
    await button("admin.issue");
  });

  it("makes a code for a payer who got none, and reads the record again", async () => {
    answers["admin/tickets/undelivered"] = { body: { tickets: [ticket("t1", { payer: "tx-1" })] } };
    answers["admin/tickets/t1/code"] = { body: { code: "CODE-1" } };
    render(AdminView);
    expect(await screen.findByText(/tx-1/)).toBeTruthy();
    await waitFor(() => expect(sent("actions")).toHaveLength(1));
    await press("support.ticket.newCode");
    expect(await screen.findByText("CODE-1")).toBeTruthy();
    await waitFor(() => expect(sent("actions")).toHaveLength(2));
    // It asks before it replaces that one.
    await press("support.ticket.newCode");
    await screen.findByText("support.ticket.newCodeAsk");
    expect(sent("tickets/t1/code")).toHaveLength(1);
  });

  it("finds support, takes a ticket back and ends a membership, asking first", async () => {
    const key = "k".repeat(64);
    answers["admin/support/find"] = {
      body: {
        tickets: [ticket("t1", { state: "used" }), ticket("t2", { state: "revoked" })],
        members: [{ key, level: 3, until: "2027-01-22T00:00:00.000Z" }]
      }
    };
    answers["admin/tickets/t1/revoke"] = { body: null };
    answers["admin/members/end"] = { body: null };
    render(AdminView);
    await fireEvent.input(await screen.findByLabelText("admin.find.field"), {
      target: { value: " a@b.test " }
    });
    await press("admin.find.go");
    await waitFor(() => expect(sent("support/find")).toEqual([{ query: "a@b.test" }]));

    // Only the ticket in use can be taken back.
    await press("admin.revoke");
    expect(sent("tickets/t1/revoke")).toHaveLength(0);
    await press("admin.revoke");
    await waitFor(() => expect(screen.getAllByText(/state\.revoked/)).toHaveLength(2));

    await press("admin.end");
    await press("admin.end");
    await waitFor(() => expect(sent("members/end")).toEqual([{ key }]));
    expect(await screen.findByText("admin.ticket.state.ended")).toBeTruthy();
  });

  it("makes a ticket by hand", async () => {
    answers["admin/tickets"] = { body: { id: "t9", code: "CODE-9" } };
    render(AdminView);
    await fireEvent.click(await screen.findByRole("radio", { name: "Lv. 3" }));
    await fireEvent.input(screen.getByLabelText("admin.days"), { target: { value: "0" } });
    expect((await button("admin.issue")).hasAttribute("disabled")).toBe(true);
    await fireEvent.input(screen.getByLabelText("admin.days"), { target: { value: "62" } });
    await fireEvent.input(screen.getByLabelText("admin.note"), { target: { value: "Patreon" } });
    await press("admin.issue");
    expect(await screen.findByText("CODE-9")).toBeTruthy();
    expect(sent("tickets")).toEqual([{ level: 3, days: 62, note: "Patreon" }]);
  });

  it("shows what was changed, by whom", async () => {
    answers["admin/actions"] = {
      body: {
        actions: [
          { id: "2", at, name: "miku", action: "ticket.issue", details: { level: 2, note: "Rin" } },
          { id: "1", at, name: null, action: "something.new", details: {} }
        ]
      }
    };
    render(AdminView);
    const [first, second] = (await screen.findByText(/miku/)).closest("ul")!.children;
    expect(within(first as HTMLElement).getByText("Lv. 2 · Rin")).toBeTruthy();
    expect(within(second as HTMLElement).getByText("something.new")).toBeTruthy();
  });
});
