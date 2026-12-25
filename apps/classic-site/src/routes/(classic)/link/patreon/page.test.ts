import { cleanup, render, waitFor } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";

const { goto, start, finishPatreon } = vi.hoisted(() => ({
  goto: vi.fn(),
  start: vi.fn(),
  finishPatreon: vi.fn()
}));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("#classic/account/account.svelte.js", () => ({ account: { start } }));
vi.mock("#classic/account/supporter.svelte.js", () => ({ supporter: { finishPatreon } }));
vi.mock("#classic/i18n/text.svelte.js", () => ({
  getClassicText: () => ({ t: (key: string) => key })
}));
import Callback from "./+page.svelte";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  history.replaceState(null, "", "/");
});

it("finishes after startup and replaces the callback with My support", async () => {
  history.replaceState(null, "", "/classic/link/patreon?code=example&state=state");
  finishPatreon.mockResolvedValueOnce("//example.com");
  render(Callback);
  await waitFor(() =>
    expect(goto).toHaveBeenCalledWith("/classic/settings#my-support", { replaceState: true })
  );
  expect(start).toHaveBeenCalledBefore(finishPatreon);
  expect(finishPatreon.mock.calls[0]?.[0].get("code")).toBe("example");
});
