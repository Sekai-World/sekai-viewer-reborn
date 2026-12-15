// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createShortcutMatcher, isTypingTarget, SEQUENCE_TIMEOUT_MS } from "./shortcuts.js";

const press = (
  key: string,
  extra: Partial<Parameters<ReturnType<typeof createShortcutMatcher>["match"]>[0]> = {}
) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  typing: false,
  ...extra
});

describe("createShortcutMatcher", () => {
  it("maps single keys", () => {
    const { match } = createShortcutMatcher();
    expect(match(press("/"), 0)).toEqual({ type: "focus-search" });
    expect(match(press(","), 0)).toEqual({ type: "open-layer", id: "settings" });
    expect(match(press("?"), 0)).toEqual({ type: "open-layer", id: "shortcuts" });
  });

  it("goes to an entry with g and its letter", () => {
    const { match } = createShortcutMatcher();
    expect(match(press("g"), 0)).toBeNull();
    expect(match(press("L"), 500)).toEqual({ type: "go", id: "library" });
  });

  it("forgets g after the timeout or another key", () => {
    const { match } = createShortcutMatcher();
    match(press("g"), 0);
    expect(match(press("f"), SEQUENCE_TIMEOUT_MS + 1)).toBeNull();
    match(press("g"), 0);
    expect(match(press("x"), 10)).toBeNull();
    expect(match(press("f"), 20)).toBeNull();
  });

  it("leaves keys alone while typing or with a modifier", () => {
    const { match } = createShortcutMatcher();
    expect(match(press("/", { typing: true }), 0)).toBeNull();
    expect(match(press(",", { metaKey: true }), 0)).toBeNull();
    match(press("g"), 0);
    expect(match(press("n", { ctrlKey: true }), 1)).toBeNull();
  });
});

describe("isTypingTarget", () => {
  it("is true for text fields and editable elements only", () => {
    const text = document.createElement("input");
    const search = Object.assign(document.createElement("input"), { type: "search" });
    const checkbox = Object.assign(document.createElement("input"), { type: "checkbox" });
    const editable = document.createElement("div");
    editable.contentEditable = "true";
    Object.defineProperty(editable, "isContentEditable", { value: true });
    expect(isTypingTarget(text)).toBe(true);
    expect(isTypingTarget(search)).toBe(true);
    expect(isTypingTarget(document.createElement("textarea"))).toBe(true);
    expect(isTypingTarget(editable)).toBe(true);
    expect(isTypingTarget(checkbox)).toBe(false);
    expect(isTypingTarget(document.createElement("button"))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});
