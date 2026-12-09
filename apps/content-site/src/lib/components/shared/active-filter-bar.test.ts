import { describe, expect, it } from "vitest";
import {
  buildActiveFilterChips,
  getChipFocusTargetKey,
  getListResultCount,
  removeCardUnitFilter,
  withoutValue
} from "./active-filter-bar";

describe("buildActiveFilterChips", () => {
  it("builds chips in spec order, with text, toggle, and per-value chips", () => {
    const chips = buildActiveFilterChips([
      { kind: "text", group: "name", label: "Name", value: "  miku " },
      {
        kind: "values",
        group: "unit",
        values: ["piapro", "light_sound"],
        label: (value) => value.toUpperCase(),
        icon: (value) => ({ kind: "unit", unit: value })
      },
      { kind: "toggle", group: "regionLimited", label: "Exclusive", active: true }
    ]);

    expect(chips).toEqual([
      { key: "name:miku", group: "name", value: "miku", label: "Name: miku" },
      {
        key: "unit:piapro",
        group: "unit",
        value: "piapro",
        label: "PIAPRO",
        icon: { kind: "unit", unit: "piapro" }
      },
      {
        key: "unit:light_sound",
        group: "unit",
        value: "light_sound",
        label: "LIGHT_SOUND",
        icon: { kind: "unit", unit: "light_sound" }
      },
      { key: "regionLimited:true", group: "regionLimited", value: "true", label: "Exclusive" }
    ]);
  });

  it("leaves out empty text, switches that are off, and empty or repeated values", () => {
    const chips = buildActiveFilterChips([
      { kind: "text", group: "name", label: "Name", value: "   " },
      { kind: "toggle", group: "ongoing", label: "Ongoing", active: false },
      { kind: "values", group: "type", values: ["", "a", "a"], label: (value) => value }
    ]);

    expect(chips.map((chip) => chip.key)).toEqual(["type:a"]);
  });

  it("keeps a toggle's icon and a value without an icon", () => {
    const [toggle, value] = buildActiveFilterChips([
      {
        kind: "toggle",
        group: "ongoing",
        label: "Ongoing",
        active: true,
        icon: { kind: "icon", icon: "mdi:play" }
      },
      { kind: "values", group: "tag", values: ["other"], label: (v) => v, icon: () => undefined }
    ]);

    expect(toggle?.icon).toEqual({ kind: "icon", icon: "mdi:play" });
    expect(value).not.toHaveProperty("icon");
  });
});

describe("getChipFocusTargetKey", () => {
  it("prefers the next chip, then the previous one", () => {
    expect(getChipFocusTargetKey(["a", "b", "c"], "a")).toBe("b");
    expect(getChipFocusTargetKey(["a", "b", "c"], "b")).toBe("c");
    expect(getChipFocusTargetKey(["a", "b", "c"], "c")).toBe("b");
  });

  it("returns null for the only chip or an unknown key", () => {
    expect(getChipFocusTargetKey(["a"], "a")).toBeNull();
    expect(getChipFocusTargetKey(["a"], "x")).toBeNull();
  });
});

describe("withoutValue", () => {
  it("removes every copy of the value", () => {
    expect(withoutValue(["a", "b", "a"], "a")).toEqual(["b"]);
  });
});

describe("removeCardUnitFilter", () => {
  it("drops the support units with Virtual Singer", () => {
    expect(removeCardUnitFilter(["piapro", "idol"], ["light_sound"], "piapro")).toEqual({
      unit: ["idol"],
      supportUnit: []
    });
  });

  it("keeps the support units while Virtual Singer stays selected", () => {
    expect(removeCardUnitFilter(["piapro", "idol"], ["light_sound"], "idol")).toEqual({
      unit: ["piapro"],
      supportUnit: ["light_sound"]
    });
  });
});

describe("getListResultCount", () => {
  it("is the total when nothing loaded is hidden", () => {
    expect(
      getListResultCount({ total: 27, loadedCount: 24, visibleCount: 24, hasNext: true })
    ).toBe(27);
  });

  it("is unknown without a total", () => {
    expect(
      getListResultCount({ total: null, loadedCount: 3, visibleCount: 3, hasNext: false })
    ).toBeNull();
  });

  it("is unknown while hidden spoilers make the total too large and more pages remain", () => {
    expect(
      getListResultCount({ total: 27, loadedCount: 24, visibleCount: 22, hasNext: true })
    ).toBeNull();
  });

  it("counts the visible results once every page has loaded", () => {
    expect(
      getListResultCount({ total: 27, loadedCount: 27, visibleCount: 25, hasNext: false })
    ).toBe(25);
  });
});
