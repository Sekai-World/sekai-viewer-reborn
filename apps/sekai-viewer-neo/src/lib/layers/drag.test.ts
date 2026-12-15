import { describe, expect, it } from "vitest";
import { DISMISS_DISTANCE, dragOffsetFor, shouldDismiss } from "./drag.js";

describe("drag to dismiss", () => {
  it("closes after a long pull or a quick flick", () => {
    expect(shouldDismiss(DISMISS_DISTANCE, 0)).toBe(true);
    expect(shouldDismiss(40, 0.8)).toBe(true);
  });

  it("springs back after a short, slow pull or a tap", () => {
    expect(shouldDismiss(60, 0.1)).toBe(false);
    expect(shouldDismiss(4, 2)).toBe(false);
  });

  it("follows a downward pull fully and an upward one only a little", () => {
    expect(dragOffsetFor(80)).toBe(80);
    expect(dragOffsetFor(-100)).toBe(-20);
  });
});
