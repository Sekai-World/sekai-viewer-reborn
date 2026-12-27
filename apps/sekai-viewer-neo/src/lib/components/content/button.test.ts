// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import Button from "./Button.svelte";

afterEach(cleanup);
const children = createRawSnippet(() => ({ render: () => "<span>Open</span>" }));

it("does not submit a form by default and respects disabled actions", async () => {
  const onclick = vi.fn();
  const { rerender } = render(Button, { children, onclick, disabled: true, busy: true });
  const button = screen.getByRole("button", { name: "Open", busy: true });
  expect(button.getAttribute("type")).toBe("button");
  expect(button.classList).toContain("min-h-10");
  button.click();
  expect(onclick).not.toHaveBeenCalled();
  await rerender({ disabled: false, busy: false, size: "lg" });
  const enabled = screen.getByRole("button", { name: "Open", busy: false });
  expect(enabled.classList).toContain("min-h-11");
  enabled.click();
  expect(onclick).toHaveBeenCalledOnce();
});

it("keeps a primary action with an href a native link", () => {
  render(Button, { children, href: "/library", variant: "primary", size: "sm", busy: true });
  const link = screen.getByRole("link", { name: "Open", busy: true });
  expect(link.getAttribute("href")).toBe("/library");
  expect(link.classList).toContain("px-3");
});
