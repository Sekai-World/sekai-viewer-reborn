import { describe, expect, it } from "vitest";
import { readLayerStack, stackWithLayer, stepsBackTo, type LayerEntry } from "./layers.js";

const settings: LayerEntry = { id: "settings", key: "a" };
const shortcuts: LayerEntry = { id: "shortcuts", key: "b" };

describe("stackWithLayer", () => {
  it("puts a new layer on top", () => {
    expect(stackWithLayer([settings], "shortcuts", "b")).toEqual([settings, shortcuts]);
  });

  it("does nothing when the layer is on top already", () => {
    expect(stackWithLayer([settings, shortcuts], "shortcuts", "c")).toBeNull();
  });

  it("brings an open layer back to the top by closing the ones above it", () => {
    expect(stackWithLayer([settings, shortcuts], "settings", "c")).toEqual([settings]);
  });
});

describe("readLayerStack", () => {
  it("is empty without state", () => {
    expect(readLayerStack(undefined)).toEqual([]);
    expect(readLayerStack({})).toEqual([]);
  });

  it("drops entries this release does not know", () => {
    const state = {
      layers: [settings, { id: "gone", key: "x" }, null]
    } as unknown as App.PageState;
    expect(readLayerStack(state)).toEqual([settings]);
  });
});

describe("stepsBackTo", () => {
  it("counts the layers above the wanted depth", () => {
    expect(stepsBackTo([settings, shortcuts], 0)).toBe(2);
    expect(stepsBackTo([settings, shortcuts], 1)).toBe(1);
    expect(stepsBackTo([settings], 3)).toBe(0);
  });
});
