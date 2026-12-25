// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("dims only the outer replacement after the selection beat, then restores it immediately", () => {
  const css = readFileSync("src/app.css", "utf8");
  const style = document.createElement("style");
  // Load just the pending rules; jsdom does not process the Tailwind entry point.
  style.textContent = css.slice(
    css.indexOf("main:not([data-standard])"),
    css.indexOf(".char-busy {")
  );
  const main = document.createElement("main");
  const tabs = document.createElement("nav");
  const panel = document.createElement("section");
  const results = document.createElement("div");
  main.append(tabs, panel);
  panel.append(results);
  document.head.append(style);
  document.body.append(main);
  try {
    main.dataset.standard = "";
    main.setAttribute("aria-busy", "true");
    results.dataset.results = "";
    const dimmed = () =>
      [main, tabs, panel, results].filter((node) => getComputedStyle(node).opacity === "0.65");
    expect(dimmed()).toEqual([results]);
    panel.dataset.results = "";
    expect(dimmed()).toEqual([panel]);
    expect(getComputedStyle(panel).transition).toContain("var(--stagger)");
    main.dataset.pagePending = "";
    expect(dimmed()).toEqual([main]);
    delete main.dataset.pagePending;
    main.setAttribute("aria-busy", "false");
    expect(dimmed()).toEqual([]);
    expect(getComputedStyle(panel).transition).not.toContain("var(--stagger)");
  } finally {
    main.remove();
    style.remove();
  }
});
