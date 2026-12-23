// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("#lib/layers/controller.js", () => ({
  pageUrl: () => new URL("https://example.test/library?cat=cards")
}));
vi.mock("#lib/i18n/context.js", () => ({ useText: () => () => ({ t: (key: string) => key }) }));
const { default: Dock } = await import("./Dock.svelte");

afterEach(cleanup);

it("marks only the pending destination and restores the current entry on cancellation", async () => {
  const { rerender } = render(Dock, { pendingPath: undefined });
  const current = () => screen.getByRole("link", { current: "page" }).getAttribute("href");
  expect(current()).toBe("/library");
  await rerender({ pendingPath: "/characters/21" });
  expect(current()).toBe("/characters");
  await rerender({ pendingPath: "/me" });
  expect(current()).toBe("/me");
  await rerender({ pendingPath: undefined });
  expect(current()).toBe("/library");
});
