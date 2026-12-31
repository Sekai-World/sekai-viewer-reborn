// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, expect, it } from "vitest";
import SettingsSection from "./SettingsSection.svelte";

const region = { id: "region", title: "Region", summary: "JP · English", desktop: false };
const time = { id: "time", title: "Time", summary: "24h", desktop: false };

afterEach(() => {
  cleanup();
  localStorage.clear();
});

it("opens just region by default and remembers each mobile section separately", async () => {
  render(SettingsSection, region);
  render(SettingsSection, time);
  const first = screen.getByRole("button", { name: "Region", expanded: true });
  const second = screen.getByRole("button", { name: "Time 24h", expanded: false });
  await fireEvent.click(second);
  expect(first.getAttribute("aria-expanded")).toBe("true");
  expect(screen.queryByText("24h")).toBeNull();
  await fireEvent.click(first);
  cleanup();
  render(SettingsSection, region);
  render(SettingsSection, time);
  expect(screen.getByRole("button", { name: "Region JP · English", expanded: false })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Time", expanded: true })).toBeTruthy();
});

it("keeps desktop sections visible without changing mobile choices", async () => {
  const { rerender } = render(SettingsSection, time);
  const body = document.getElementById(screen.getByRole("button").getAttribute("aria-controls")!);
  expect(body?.classList.contains("hidden")).toBe(true);
  await rerender({ ...time, desktop: true });
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByRole("heading", { name: "Time" }).id).toBe("settings-time");
  expect(body?.classList.contains("hidden")).toBe(false);
  await rerender(time);
  expect(screen.getByRole("button", { expanded: false })).toBeTruthy();
});
