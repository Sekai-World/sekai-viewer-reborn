// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import { namedPin } from "#lib/prefs/layout.js";

vi.mock("#lib/layers/controller.js", () => ({
  pageUrl: () => new URL("https://example.test/library?cat=cards")
}));
const layout = vi.hoisted(() => ({ dock: ["now", "library", "characters", "me"] }));
vi.mock("#lib/prefs/prefs.svelte.js", () => ({ prefs: { current: { layout } } }));
vi.mock("#lib/pending-url.svelte.js", () => ({
  pendingUrl: (path: string) => {
    if (path === "/characters") return new URL("https://example.test/characters?c=21");
    return path === "/me" ? new URL("https://example.test/me?tab=owned") : null;
  }
}));
vi.mock("#lib/i18n/context.js", () => ({ useText: () => () => ({ t: (key: string) => key }) }));
const { default: Dock } = await import("./Dock.svelte");

afterEach(() => {
  cleanup();
  layout.dock = ["now", "library", "characters", "me"];
});

it("marks only the pending destination and restores the current entry on cancellation", async () => {
  const { rerender } = render(Dock, { pendingPath: undefined });
  expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
    "/",
    "/library",
    "/characters",
    "/me"
  ]);
  expect(screen.queryByRole("button")).toBeNull();
  const current = () => screen.getByRole("link", { current: "page" }).getAttribute("href");
  expect(current()).toBe("/library");
  await rerender({ pendingPath: "/characters/21" });
  expect(current()).toBe("/characters");
  await rerender({ pendingPath: "/me" });
  expect(current()).toBe("/me");
  await rerender({ pendingPath: undefined });
  expect(current()).toBe("/library");
});

it("keeps compact character links accessible and shows the saved filter name", async () => {
  layout.dock = ["character:21", namedPin("find:cat=cards&c=21", "My cards"), "oshi"];
  const { rerender } = render(Dock, { pendingPath: undefined });
  const character = screen.getByRole("link", { name: "character.21" });
  expect(character.textContent?.trim()).toBe("character.short.21");
  expect(character.getAttribute("title")).toBe("character.21");
  expect(screen.getByRole("link", { name: "me.oshi.title" }).textContent?.trim()).toBe(
    "characters.oshi.short"
  );
  expect(screen.getByRole("link", { name: "My cards" }).getAttribute("href")).toBe(
    "/library?cat=cards&c=21"
  );
  await rerender({ pendingPath: "/characters" });
  expect(character.getAttribute("aria-current")).toBe("page");
  expect(
    screen.getByText("character.short.21").style.getPropertyValue("view-transition-name")
  ).toMatch(/^dock-label-\d+$/);
});

it("orders shortcuts and marks More only for a missing primary without an exact match", async () => {
  layout.dock = ["owned", "cards"];
  const { container, rerender } = render(Dock, { pendingPath: undefined });
  const more = screen.getByRole("button", { name: "layout.more" });
  const panel = document.getElementById(more.getAttribute("popovertarget") ?? "");
  if (!panel) throw new Error("Missing popover");
  expect(panel.getAttribute("popover")).toBe("auto");
  const links = Array.from(container.querySelectorAll("li > a"));
  expect(links.map((a) => a.getAttribute("href"))).toEqual(["/me?tab=owned", "/library?cat=cards"]);
  expect(links[1]?.getAttribute("aria-current")).toBe("page");
  await rerender({ pendingPath: "/me" });
  expect(links[0]?.getAttribute("aria-current")).toBe("page");
  expect(more.hasAttribute("aria-current")).toBe(false);
  await rerender({ pendingPath: "/characters" });
  expect(more.getAttribute("aria-current")).toBe("true");
  const selected = panel.querySelector("a[aria-current=page]");
  if (!selected) throw new Error("Missing active destination");
  expect(selected.getAttribute("href")).toBe("/characters");
  panel.hidePopover = vi.fn();
  selected.addEventListener("click", (event) => event.preventDefault());
  await fireEvent.click(selected);
  expect(panel.hidePopover).toHaveBeenCalledOnce();
  await rerender({ pendingPath: undefined });
  expect(more.hasAttribute("aria-current")).toBe(false);
  expect(links[1]?.getAttribute("aria-current")).toBe("page");
});
