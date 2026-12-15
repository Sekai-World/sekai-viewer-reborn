import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contrast, normalizeHex, toneAt, rgbToOklch, hexToRgb } from "./color.js";
import {
  characterColor,
  characterIds,
  defaultThemeChoice,
  derivePalette,
  guaranteedPairs,
  paletteCss,
  parseThemeChoice,
  seedOf,
  serializeThemeChoice,
  themeTokenNames
} from "./palette.js";

const extremes = [
  "#000000",
  "#ffffff",
  "#808080",
  "#ff0000",
  "#0000ff",
  "#ffff00",
  "#00ff00",
  "#ff00ff"
];

describe("derivePalette", () => {
  it.each([...characterIds.map((id) => characterColor(id)), ...extremes])(
    "keeps every guaranteed contrast for %s in both modes",
    (seed) => {
      const palette = derivePalette(seed);
      for (const tokens of [palette.light, palette.dark]) {
        for (const pair of guaranteedPairs(tokens)) {
          expect(contrast(pair.text, pair.on)).toBeGreaterThanOrEqual(pair.min);
        }
      }
    }
  );

  it("keeps a light seed's own color as its bright tone", () => {
    // Len's yellow is too light for white text, so the brand darkens, but the tint keeps it.
    const palette = derivePalette(characterColor(23));
    expect(palette.light["brand-tint"]).toBe("#ffee11");
    expect(contrast("#ffffff", palette.light.brand)).toBeGreaterThanOrEqual(4.5);
  });

  it("is what src/app.css ships for the default theme", () => {
    const css = readFileSync(new URL("../../app.css", import.meta.url), "utf8");
    const block = (selector: string): string => {
      const start = css.indexOf(`${selector} {`);
      return css.slice(start, css.indexOf("}", start));
    };
    const palette = derivePalette(seedOf(defaultThemeChoice));
    for (const [selector, tokens] of [
      [":root", palette.light],
      [":root.dark", palette.dark]
    ] as const) {
      const declared = block(selector);
      for (const name of themeTokenNames) {
        expect(declared, `${selector} --${name}`).toContain(`--${name}: ${tokens[name]};`);
      }
    }
  });
});

describe("theme choice", () => {
  it("round-trips characters and custom colors", () => {
    expect(parseThemeChoice(serializeThemeChoice({ kind: "character", id: 12 }))).toEqual({
      kind: "character",
      id: 12
    });
    expect(parseThemeChoice("#ABCDEF")).toEqual({ kind: "custom", hex: "#abcdef" });
  });

  it("falls back to Miku for anything else", () => {
    for (const value of [null, "", "0", "27", "abcdef", "#abc", "miku"]) {
      expect(parseThemeChoice(value)).toEqual(defaultThemeChoice);
    }
  });

  it("writes CSS that outranks the default tokens", () => {
    const css = paletteCss(derivePalette("#ff0000"));
    expect(css.startsWith(":root:root{--bg:")).toBe(true);
    expect(css).toContain(":root:root.dark{");
  });
});

describe("color", () => {
  it("normalizes hex input", () => {
    expect(normalizeHex(" FF00aa ")).toBe("#ff00aa");
    expect(normalizeHex("#12345")).toBeNull();
  });

  it("round-trips a color through OKLCH", () => {
    const seed = "#33ccbb";
    const oklch = rgbToOklch(hexToRgb(seed));
    expect(toneAt(oklch, oklch.l)).toBe(seed);
  });
});
