import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  colorDistance,
  contrast,
  normalizeHex,
  toneAt,
  rgbToOklch,
  hexToRgb,
  rgbToHex
} from "./color.js";
import {
  accentColors,
  autoAccent,
  characterColor,
  characterIds,
  chromeColor,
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

const lightness = (hex: string): number => rgbToOklch(hexToRgb(hex)).l;
const hue = (hex: string): number => rgbToOklch(hexToRgb(hex)).h;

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
      expect(chromeColor(palette, true)).toBe(palette.dark.brand);
      expect(chromeColor(palette, false)).toBe(palette.light.brand);
    }
  );

  it.each([...characterIds.map((id) => characterColor(id)), ...extremes])(
    "distinguishes selected controls and keeps dark hero captions readable for %s",
    (seed) => {
      const { dark } = derivePalette(seed);
      expect(dark["brand-fg"]).toBe("#ffffff");
      expect(contrast(dark.brand, dark.bg)).toBeGreaterThanOrEqual(3);
      expect(contrast(dark.brand, dark.surf)).toBeGreaterThanOrEqual(3);
      expect(lightness(dark.hero)).toBeLessThan(lightness(dark.brand));
      expect(contrast(dark["brand-tint"], dark.hero)).toBeGreaterThanOrEqual(4.5);
      const [r, g, b] = hexToRgb(dark.hero);
      const secondary = rgbToHex([0.8 + r * 0.2, 0.8 + g * 0.2, 0.8 + b * 0.2]);
      expect(contrast(secondary, dark.hero)).toBeGreaterThanOrEqual(4.5);
    }
  );

  it.each([
    ["Mizuki", 20],
    ["Miku", 21],
    ["Len", 23]
  ] as const)("deepens %s's bright fills only in dark mode without dimming links", (_name, id) => {
    const seed = characterColor(id);
    const { light, dark } = derivePalette(seed);
    expect(Math.abs(lightness(light.brand) - lightness(seed))).toBeLessThanOrEqual(0.02);
    expect(lightness(light.hero)).toBeGreaterThan(lightness(seed) - 0.06);
    expect(light["brand-fg"]).toBe(light.fg);
    expect(lightness(dark.brand)).toBeLessThan(0.56);
    expect(dark.hi).toBe(seed);
    expect(Math.abs(hue(dark.brand) - hue(seed))).toBeLessThan(3);
  });

  it("keeps the light-mode choice of ink for dark and midtone seeds", () => {
    // Toya's blue and Luka's blue need the smaller change to carry white text.
    for (const id of [12, 26] as const) {
      const palette = derivePalette(characterColor(id));
      expect(palette.light["brand-fg"]).toBe("#ffffff");
      expect(palette.dark["brand-fg"]).toBe("#ffffff");
      expect(Math.abs(lightness(palette.light.brand) - lightness(characterColor(id)))).toBeLessThan(
        0.01
      );
    }
    // Kanade's mauve sits between: it moves the least toward dark text.
    expect(derivePalette(characterColor(17)).light["brand-fg"]).not.toBe("#ffffff");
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

describe("autoAccent", () => {
  it("keeps every character's accent well away from its theme color", () => {
    for (const id of characterIds) {
      const seed = characterColor(id);
      const picked = colorDistance(accentColors[autoAccent(seed)], seed);
      // Clear of the 0.12 the settings call "close to your theme color" (Akito's orange is
      // the nearest, at 0.19 from rose).
      expect(picked, `character ${id}`).toBeGreaterThanOrEqual(0.15);
      for (const color of Object.values(accentColors)) {
        expect(picked).toBeGreaterThanOrEqual(colorDistance(color, seed));
      }
    }
  });

  it("picks rose, the default accent, for the default theme", () => {
    expect(autoAccent(seedOf(defaultThemeChoice))).toBe("rose");
  });

  it("names the colors src/app.css gives --now", () => {
    const css = readFileSync(new URL("../../app.css", import.meta.url), "utf8");
    const now = [...css.matchAll(/--now:\s*(#[0-9a-f]{6});/g)].map((match) => match[1]);
    expect(now).toEqual(Object.values(accentColors));
  });
});

describe("news category and supporter badge colors", () => {
  it("read at 4.5:1 on every theme's surf and bg in both modes", () => {
    const css = readFileSync(new URL("../../app.css", import.meta.url), "utf8");
    const block = (selector: string): string => {
      const start = css.indexOf(`${selector} {`);
      return css.slice(start, css.indexOf("}", start));
    };
    const fixedColors = (selector: string): string[] =>
      [...block(selector).matchAll(/--(?:news-[a-z]+|supporter-\d):\s*(#[0-9a-f]{6});/g)].map(
        (match) => match[1]
      );
    const light = fixedColors(":root");
    const dark = fixedColors(":root.dark");
    expect(light).toHaveLength(11);
    expect(dark).toHaveLength(11);
    for (const seed of [...characterIds.map((id) => characterColor(id)), ...extremes]) {
      const palette = derivePalette(seed);
      for (const [colors, tokens] of [
        [light, palette.light],
        [dark, palette.dark]
      ] as const) {
        for (const color of colors) {
          for (const surface of [tokens.surf, tokens.bg]) {
            expect(
              contrast(color, surface),
              `${color} on ${surface} (${seed})`
            ).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    }
  });
});
