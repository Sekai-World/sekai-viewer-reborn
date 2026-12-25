// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, expect, it, vi } from "vitest";
import { openLayer, pageUrl } from "#lib/layers/controller.js";
import { defaultLayout, namedPin, presetItems } from "#lib/prefs/layout.js";

vi.mock("#lib/layers/controller.js", () => ({ pageUrl: vi.fn(), openLayer: vi.fn() }));
vi.mock("#lib/i18n/context.js", () => ({
  useText: () => () => ({
    t: (key: string) => key,
    f: (_key: string, values: { name: string; number: number }) =>
      `${values.name} · ${values.number}`
  })
}));

vi.stubGlobal("matchMedia", () => ({
  matches: false,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn()
}));
const { prefs } = await import("#lib/prefs/prefs.svelte.js");
const { default: PinLayer } = await import("./PinLayer.svelte");
vi.unstubAllGlobals();

afterEach(() => {
  cleanup();
  prefs.current.layout = defaultLayout;
  localStorage.clear();
  vi.clearAllMocks();
});

function show(path: string) {
  vi.mocked(pageUrl).mockReturnValue(new URL(path, "https://example.org"));
  render(PinLayer);
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const input = () => screen.getByRole<HTMLInputElement>("textbox", { name: "layout.pinName" });

it.each([
  ["/characters?c=1", "character:1", "character.1"],
  ["/characters?oshi=1", "oshi", "me.oshi.title"],
  ["/library?cat=cards", "cards", "library.cat.cards"]
])("pins %s independently to each navigation area", async (path, id, label) => {
  show(path);
  expect(screen.getByText(label)).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
  await fireEvent.click(button("layout.pin · layout.area.sidebar"));
  expect(prefs.current.layout).toEqual({
    ...defaultLayout,
    sidebar: [...defaultLayout.sidebar, id]
  });
  expect(screen.getByRole("status").textContent).toContain("layout.pinSaved");
  await fireEvent.click(button("layout.pin · layout.area.dock"));
  await fireEvent.click(button("layout.unpin · layout.area.sidebar"));
  expect(prefs.current.layout).toEqual({ ...defaultLayout, dock: [...defaultLayout.dock, id] });
  expect(screen.getByRole("status").textContent).toContain("layout.pinRemoved");
});

it("suggests a distinct name and matches a saved filter even when its label changes", async () => {
  const first = namedPin("find:cat=cards&q=one", "library.cat.cards · 1");
  const sidebar = [...defaultLayout.sidebar, first];
  prefs.current.layout = { ...defaultLayout, sidebar };
  show("/library?cat=cards&q=two");
  expect(input().value).toBe("library.cat.cards · 2");
  expect(input().maxLength).toBe(24);
  for (const value of ["   ", "x".repeat(25)]) {
    await fireEvent.input(input(), { target: { value } });
    expect(button("layout.pin · layout.area.sidebar").disabled).toBe(true);
  }
  await fireEvent.input(input(), { target: { value: "  Blue  " } });
  await fireEvent.click(button("layout.pin · layout.area.sidebar"));
  expect(prefs.current.layout.sidebar).toEqual([
    ...sidebar,
    namedPin("find:cat=cards&q=two", "Blue")
  ]);
  await fireEvent.input(input(), { target: { value: "Another name" } });
  await fireEvent.click(button("layout.unpin · layout.area.sidebar"));
  expect(prefs.current.layout.sidebar).toEqual(sidebar);
});

it("does not replace shortcuts when full and opens the editor", async () => {
  const dock = presetItems("dock", "daily");
  prefs.current.layout = { ...defaultLayout, dock };
  show("/characters?c=4");
  expect(button("layout.pin · layout.area.dock").disabled).toBe(true);
  expect(screen.getByText("layout.full")).toBeTruthy();
  await fireEvent.click(button("layout.pinManage"));
  expect(openLayer).toHaveBeenCalledWith("personalize");
  expect(prefs.current.layout).toEqual({ ...defaultLayout, dock });
});

it("keeps Library in the sidebar and explains why", () => {
  show("/library");
  expect(button("layout.unpin · layout.area.sidebar").disabled).toBe(true);
  expect(screen.getByText("layout.sidebarHint")).toBeTruthy();
});

it("does not offer actions for an unsupported page", () => {
  show("/me");
  expect(screen.getByText("layout.pinUnavailable")).toBeTruthy();
  expect(screen.getAllByRole("button")).toEqual([button("layout.pinManage")]);
});
