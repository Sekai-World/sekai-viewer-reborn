import { describe, expect, it } from "vitest";
import type { LayerPresentation } from "#lib/layers/layers.js";
import { layerIn, layerOut, type LayerMotion } from "./layer-transition.js";

const node = {} as Element;
const motion = (
  presentation: LayerPresentation,
  desktop: boolean,
  extra: Partial<LayerMotion> = {}
): LayerMotion => ({ presentation, desktop, reduced: false, ...extra });

describe("layerIn", () => {
  it("does not move with reduced motion", () => {
    expect(layerIn(node, motion("sheet", false, { reduced: true }))).toEqual({ duration: 0 });
  });

  it("replaces the desktop content in place", () => {
    expect(layerIn(node, motion("sheet", true))).toEqual({ duration: 0 });
    expect(layerIn(node, motion("full", true))).toEqual({ duration: 0 });
  });

  it("rises from the bottom on phones, scaled by the speed setting", () => {
    for (const config of [
      layerIn(node, motion("sheet", false, { scale: 2 })),
      layerIn(node, motion("full", false, { scale: 2 }))
    ]) {
      expect(config.duration).toBe(720);
      expect(config.css?.(0, 1)).toBe("transform: translateY(100%)");
    }
  });
});

describe("layerOut", () => {
  it("does not move with reduced motion", () => {
    expect(layerOut(node, motion("full", false, { reduced: true }))).toEqual({ duration: 0 });
  });

  it("closes desktop views immediately, even after a phone drag", () => {
    expect(layerOut(node, motion("sheet", true, { dragOffset: () => 40 }))).toEqual({
      duration: 0
    });
    expect(layerOut(node, motion("full", true))).toEqual({ duration: 0 });
  });

  it("drops down from where a drag left the layer", () => {
    const config = layerOut(node, motion("sheet", false, { dragOffset: () => 40 }));
    expect(config.duration).toBe(240);
    expect(config.css?.(1, 0)).toBe("transform: translateY(calc(40px + 0 * (100% - 40px)))");
    expect(config.css?.(0, 1)).toBe("transform: translateY(calc(40px + 1 * (100% - 40px)))");
  });

  it("starts from rest without a drag offset", () => {
    const config = layerOut(node, motion("viewer", false));
    expect(config.css?.(0, 1)).toBe("transform: translateY(calc(0px + 1 * (100% - 0px)))");
  });
});
