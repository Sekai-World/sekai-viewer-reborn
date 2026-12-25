import { describe, expect, it } from "vitest";
import {
  levelFx,
  motionAttributes,
  parseCustomFx,
  parseStoredLevel,
  resolveFx,
  resolveLevel
} from "./fx.js";

describe("motion levels", () => {
  it("keeps Standard to a fade without a launch animation", () => {
    expect(levelFx.standard.intro).toBe("off");
    expect(levelFx.standard.page).toBe("fade");
  });

  it("follows the system until the visitor chooses", () => {
    expect(resolveLevel("auto", true)).toBe("off");
    expect(resolveLevel("auto", false)).toBe("standard");
    expect(resolveLevel("subtle", true)).toBe("subtle");
  });

  it("reads the earlier three-way setting", () => {
    expect(parseStoredLevel("reduce")).toBe("off");
    expect(parseStoredLevel("full")).toBe("standard");
    expect(parseStoredLevel("max")).toBe("standard");
    expect(parseStoredLevel("auto")).toBe("auto");
    expect(parseStoredLevel(null)).toBe("auto");
    expect(parseStoredLevel("custom")).toBe("custom");
  });

  it("uses the visitor's effects only at the custom level", () => {
    const custom = { ...levelFx.off, hits: true };
    expect(resolveFx("custom", custom)).toBe(custom);
    expect(resolveFx("subtle", custom)).toBe(levelFx.subtle);
  });

  it("keeps only known values from saved custom effects", () => {
    expect(parseCustomFx('{"hits":false,"page":"slide","intro":"x","notes":"no"}')).toEqual({
      ...levelFx.standard,
      hits: false,
      page: "slide"
    });
    expect(parseCustomFx("not json")).toEqual(levelFx.standard);
  });

  it("puts the switches that are on into data-fx", () => {
    expect(motionAttributes("subtle", levelFx.subtle)).toEqual({
      motion: "full",
      fx: "layers press",
      page: "fade",
      intro: "off"
    });
    expect(motionAttributes("off", levelFx.off).motion).toBe("reduce");
  });
});
