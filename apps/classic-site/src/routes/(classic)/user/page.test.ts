import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import UserPage from "./+page.svelte";

const account = vi.hoisted(() => ({
  enabled: true,
  profile: null as null | { name: string; sub: string },
  signIn: vi.fn(),
  signOut: vi.fn(),
  openPasskeys: vi.fn()
}));
const supporter = vi.hoisted(() => ({
  level: 2,
  patreonProblem: null,
  loadLinks: vi.fn(),
  loadTickets: vi.fn(),
  setHidden: vi.fn(),
  links: { available: ["kofi"], linked: ["kofi"], hidden: false },
  tickets: []
}));
vi.mock("#classic/account/account.svelte.js", () => ({ account }));
vi.mock("#classic/account/supporter.svelte.js", () => ({
  supporter,
  problemKey: () => "support.ticket.problem.other",
  problemOf: () => ""
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/user"));
  return {
    getClassicText: () => ({ locale: "en", t, tf: runtime.createClassicFormatter("en", t) })
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  account.profile = null;
});

it("offers sign-in without requesting private data", async () => {
  render(UserPage);
  expect(screen.getByRole("heading", { level: 1, name: "User" })).toBeTruthy();
  await fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  expect(account.signIn).toHaveBeenCalledOnce();
  expect(supporter.loadLinks).not.toHaveBeenCalled();
  expect(supporter.loadTickets).not.toHaveBeenCalled();
});

it("loads signed-in controls and rolls back a failed privacy change", async () => {
  account.profile = { name: "Test user", sub: "test" };
  supporter.setHidden.mockRejectedValueOnce(new Error());
  render(UserPage);
  expect(supporter.loadLinks).toHaveBeenCalledOnce();
  expect(supporter.loadTickets).toHaveBeenCalledOnce();
  expect(screen.getByRole("img", { name: "Supporter Lv. 2" })).toBeTruthy();
  await fireEvent.click(screen.getByRole("button", { name: "My passkeys" }));
  expect(account.openPasskeys).toHaveBeenCalledOnce();
  const privacy = screen.getByLabelText<HTMLInputElement>("Keep me off the public supporter list");
  await fireEvent.click(privacy);
  expect(supporter.setHidden).toHaveBeenCalledWith(true);
  await screen.findByRole("alert");
  await waitFor(() => expect(privacy.checked).toBe(false));
  await fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(account.signOut).toHaveBeenCalledOnce();
});
