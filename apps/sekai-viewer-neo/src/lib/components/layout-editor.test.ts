// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import { defaultLayout, namedPin, presetItems } from "#lib/prefs/layout.js";
const oshi = vi.hoisted(() => [] as number[]);
const openLayer = vi.hoisted(() => vi.fn());
vi.mock("#lib/local/local-store.svelte.js", () => ({ local: { data: { oshi } } }));
vi.mock("#lib/layers/controller.js", () => ({ openLayer }));
vi.stubGlobal("matchMedia", () => ({
  matches: false,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn()
}));
const { prefs } = await import("#lib/prefs/prefs.svelte.js");
const { default: LayoutEditor } = await import("./LayoutEditor.svelte");
vi.unstubAllGlobals();

vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({
    t: (key: string) => key,
    f: (key: string, { name }: { name: string }) => `${key} ${name}`
  })
}));

afterEach(() => {
  cleanup();
  oshi.length = 0;
  openLayer.mockClear();
  prefs.current.layout = defaultLayout;
  localStorage.clear();
  vi.unstubAllGlobals();
});

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const area = (id: string) => screen.getByRole("radio", { name: `layout.area.${id}` });
const preset = () =>
  screen.getByRole<HTMLSelectElement>("combobox", { name: "layout.presetLabel" });

it.each([
  { desktop: true, expected: "sidebar" },
  { desktop: false, expected: "dock" }
])("opens Edit shortcuts on $expected", ({ desktop, expected }) => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: desktop && query === "(min-width: 64rem)"
  }));
  render(LayoutEditor, { navigation: true });
  expect(area(expected).getAttribute("aria-checked")).toBe("true");
});

it("starts on desktop Home, applies presets immediately and restores only the selected area", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(min-width: 64rem)" }));
  render(LayoutEditor);
  expect(area("desktop").getAttribute("aria-checked")).toBe("true");
  expect(screen.queryByRole("list", { name: "layout.available" })).toBeNull();
  await fireEvent.change(preset(), { target: { value: "new" } });
  const desktop = presetItems("desktop", "new");
  expect(prefs.current.layout).toEqual({ ...defaultLayout, desktop });
  await fireEvent.click(area("mobile"));
  expect(preset().value).toBe("default");
  await fireEvent.change(preset(), { target: { value: "daily" } });
  expect(prefs.current.layout.mobile).toEqual(presetItems("mobile", "daily"));
  await fireEvent.click(button("settings.reset"));
  expect(prefs.current.layout).toEqual({ ...defaultLayout, desktop });
  expect(button("settings.reset").disabled).toBe(true);
});

it("keeps the moved phone Home control focused at the boundary and blocks further moves", async () => {
  prefs.current.layout = { ...defaultLayout, mobile: ["event", "cards"] };
  render(LayoutEditor);
  expect(area("mobile").getAttribute("aria-checked")).toBe("true");
  const down = button("layout.down layer.event");
  down.focus();
  await fireEvent.click(down);
  expect(document.activeElement).toBe(down);
  expect(down.getAttribute("aria-disabled")).toBe("true");
  await fireEvent.click(down);
  expect(prefs.current.layout.mobile).toEqual(["cards", "event"]);
  expect(screen.getByRole("status").textContent).toContain("2 / 2");
  await fireEvent.click(button("layout.up layer.event"));
  expect(prefs.current.layout.mobile).toEqual(["event", "cards"]);
  await fireEvent.click(button("layout.remove layer.event"));
  expect(button("layout.remove now.discover.recentCards").disabled).toBe(true);
  await fireEvent.click(button("layout.add layer.event"));
  expect(prefs.current.layout.mobile).toEqual(["cards", "event"]);
});

it("reorders by dropping on a row and keeps Library in the sidebar", async () => {
  render(LayoutEditor);
  await fireEvent.click(area("sidebar"));
  expect(button("layout.remove nav.library").disabled).toBe(true);
  const list = screen.getByRole("list", { name: "layout.visible" });
  const last = within(list).getAllByRole("listitem")[3];
  await fireEvent.dragStart(within(list).getByText("nav.library"));
  await fireEvent.dragOver(last);
  await fireEvent.drop(last);
  expect(prefs.current.layout.sidebar).toEqual(["now", "characters", "me", "library"]);
  expect(preset().value).toBe("custom");
});

it("reserves space for More when a primary destination is missing from the dock", async () => {
  render(LayoutEditor);
  await fireEvent.click(area("dock"));
  const additions = () =>
    within(screen.getByRole("list", { name: "layout.available" })).getAllByRole<HTMLButtonElement>(
      "button"
    );
  expect(additions().some((action) => !action.disabled)).toBe(true);
  await fireEvent.change(preset(), { target: { value: "daily" } });
  expect(additions().every((action) => action.disabled)).toBe(true);
  expect(screen.getByText("layout.dockHint")).toBeTruthy();
});

it("offers the oshi picker even without a favorite and keeps Home options separate", async () => {
  render(LayoutEditor);
  expect(screen.queryByRole("button", { name: "me.oshi.pick" })).toBeNull();
  expect(button("layout.remove now.oshi.title")).toBeTruthy();
  await fireEvent.click(area("dock"));
  await fireEvent.click(button("me.oshi.pick"));
  expect(openLayer).toHaveBeenCalledWith("oshi");
  expect(screen.queryByRole("button", { name: /^layout.add character\./ })).toBeNull();
  await fireEvent.click(button("layout.add me.oshi.title"));
  expect(prefs.current.layout.dock).toEqual([...defaultLayout.dock, "oshi"]);
  expect(oshi).toEqual([]);
});

it("prioritizes unpinned oshi and edits saved filters and characters independently of favorites", async () => {
  oshi.push(21, 2, 1);
  const filter = namedPin("find:cat=cards&c=21", "My cards");
  prefs.current.layout = {
    ...defaultLayout,
    sidebar: ["library", filter, "character:21", "character:9"]
  };
  render(LayoutEditor);
  await fireEvent.click(area("sidebar"));
  const additions = within(screen.getByRole("list", { name: "layout.available" })).getAllByRole(
    "button"
  );
  expect(additions.slice(0, 3).map((b) => b.getAttribute("aria-label"))).toEqual([
    "layout.add me.oshi.title",
    "layout.add character.2",
    "layout.add character.1"
  ]);
  expect(screen.getAllByRole("button", { name: /^layout.add character\./ })).toHaveLength(2);
  await fireEvent.click(button("layout.add character.2"));
  await fireEvent.click(button("layout.up My cards"));
  await fireEvent.click(button("layout.up character.9"));
  expect(prefs.current.layout.sidebar).toEqual([
    filter,
    "library",
    "character:9",
    "character:21",
    "character:2"
  ]);
  await fireEvent.click(button("layout.remove My cards"));
  await fireEvent.click(button("layout.remove character.21"));
  expect(prefs.current.layout.sidebar).toEqual(["library", "character:9", "character:2"]);
  expect(button("layout.add character.21")).toBeTruthy();
  await fireEvent.change(preset(), { target: { value: "new" } });
  expect(oshi).toEqual([21, 2, 1]);
});
