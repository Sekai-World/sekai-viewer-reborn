import {
  getGameCharacterColor,
  type GameCharacterColorId
} from "@platform/ui-shell/character-colors";
import {
  colorDistance,
  contrast,
  hexToRgb,
  normalizeHex,
  rgbToOklch,
  toneAt,
  toneWithContrast,
  type Oklch
} from "./color.js";

// Theme colors (DESIGN.md › Color › Theme color). The visitor picks a seed: one of the 26
// characters' colors or any color of their own. Every brand token derives from it, with
// contrast checked, so a light seed (Len's yellow) and a dark one (Toya's blue) both work.

export const unitCharacters = [
  { unit: "piapro", ids: [21, 22, 23, 24, 25, 26] },
  { unit: "leoneed", ids: [1, 2, 3, 4] },
  { unit: "mmj", ids: [5, 6, 7, 8] },
  { unit: "vbs", ids: [9, 10, 11, 12] },
  { unit: "wxs", ids: [13, 14, 15, 16] },
  { unit: "n25", ids: [17, 18, 19, 20] }
] as const satisfies readonly { unit: string; ids: readonly GameCharacterColorId[] }[];

export type CharacterId = (typeof unitCharacters)[number]["ids"][number];
export const characterIds: readonly CharacterId[] = unitCharacters.flatMap((group) => group.ids);

/** Hatsune Miku, the default. */
export const DEFAULT_CHARACTER: CharacterId = 21;

/** A theme choice as saved: a character id ("21") or a color of the visitor's own ("#rrggbb"). */
export type ThemeChoice =
  | { readonly kind: "character"; readonly id: CharacterId }
  | { readonly kind: "custom"; readonly hex: string };

export const defaultThemeChoice: ThemeChoice = { kind: "character", id: DEFAULT_CHARACTER };

export const characterColor = (id: CharacterId): string => getGameCharacterColor(id);

export const parseThemeChoice = (value: string | null): ThemeChoice => {
  if (value === null) return defaultThemeChoice;
  const hex = normalizeHex(value);
  if (hex && value.startsWith("#")) return { kind: "custom", hex };
  const id = Number(value);
  return (characterIds as readonly number[]).includes(id)
    ? { kind: "character", id: id as CharacterId }
    : defaultThemeChoice;
};

export const serializeThemeChoice = (choice: ThemeChoice): string =>
  choice.kind === "character" ? String(choice.id) : choice.hex;

export const seedOf = (choice: ThemeChoice): string =>
  choice.kind === "character" ? characterColor(choice.id) : choice.hex;

export const themeTokenNames = [
  "bg",
  "surf",
  "line",
  "line2",
  "fg",
  "muted",
  "soft",
  "hi",
  "brand",
  "hero",
  "brand-fg",
  "brand-tint",
  "lane",
  "scrim"
] as const;
export type ThemeTokens = Record<(typeof themeTokenNames)[number], string>;
export type ThemePalette = { readonly light: ThemeTokens; readonly dark: ThemeTokens };

// The neutrals keep these lightness and chroma values and take the seed's hue, so pages lean
// slightly toward the theme without coloring text or surfaces.
const neutralBase = {
  light: {
    bg: "#f3f8f7",
    line: "#d6e4e1",
    line2: "#b5ccc8",
    fg: "#0f2724",
    muted: "#5a706c",
    soft: "#3b524e"
  },
  dark: {
    bg: "#141719",
    surf: "#1d2225",
    line: "#30373b",
    line2: "#445055",
    fg: "#e5eeec",
    muted: "#a0afaf",
    soft: "#c2cbce"
  }
} as const;

const defaultHue = rgbToOklch(hexToRgb(seedOf(defaultThemeChoice))).h;

const tintNeutral = (base: string, seed: Oklch, relative = false): string => {
  const neutral = rgbToOklch(hexToRgb(base));
  // A grey seed gives grey neutrals; a vivid one gives the base's own slight tint.
  const chroma = neutral.c * Math.min(1, seed.c / 0.06);
  // Rotate the dark reference palette together, preserving the cooler charcoal behind the accents.
  const hue = relative ? neutral.h + seed.h - defaultHue : seed.h;
  return toneAt({ l: neutral.l, c: chroma, h: hue }, neutral.l);
};

const lightness = (hex: string): number => rgbToOklch(hexToRgb(hex)).l;

const mix = (hex: string, percent: number): string =>
  `color-mix(in srgb, ${hex} ${percent}%, transparent)`;

/** Dark fills start here, then lift only enough to stand out against the page. */
const DARK_BRAND_L = 0.52;

/** Every theme token, in light and dark mode, for a seed color. */
export const derivePalette = (seedHex: string): ThemePalette => {
  const seed = rgbToOklch(hexToRgb(seedHex));
  const lightBg = tintNeutral(neutralBase.light.bg, seed);
  const lightSurf = "#ffffff";
  const darkTone = (key: keyof typeof neutralBase.dark) =>
    tintNeutral(neutralBase.dark[key], seed, true);
  const darkBg = darkTone("bg");
  const darkSurf = darkTone("surf");

  // Light mode keeps the seed and takes whichever text needs the smaller lightness change
  // to read on it (4.5:1): the palette's dark ink on a light seed, white on a dark one.
  const ink = tintNeutral(neutralBase.light.fg, seed);
  const forWhite = toneWithContrast(seed, seed.l, ["#ffffff"], 4.5, -1);
  const forInk = toneWithContrast(seed, seed.l, [ink], 4.5, 1);
  const inkText = Math.abs(lightness(forInk) - seed.l) < Math.abs(lightness(forWhite) - seed.l);
  const brandFg = inkText ? ink : "#ffffff";
  const brand = inkText ? forInk : forWhite;
  const brandL = lightness(brand);
  const hero = toneWithContrast(seed, Math.max(0, brandL - 0.05), [brandFg], 4.5, 1);
  const tint = inkText
    ? toneWithContrast(seed, brandL, [brand, hero], 3, -1)
    : toneWithContrast(seed, Math.max(seed.l, 0.86), [brand, hero], 3, 1);

  // One dark fill for headers, banners and controls. Keep the chosen hue, with enough
  // separation to see the selected control on a panel, and white ink on the fill.
  const darkBrand = toneWithContrast(seed, DARK_BRAND_L, [darkBg, darkSurf], 3, 1);
  // The event's secondary text uses white at 80% opacity, so give it a deeper background.
  const darkHero = toneAt(seed, lightness(darkBrand) - 0.06);
  const darkTint = toneWithContrast(seed, Math.max(seed.l, 0.86), [darkHero], 4.5, 1);
  // Links and focus marks sit on the page rather than the brand fill.
  const lightHi = toneWithContrast(seed, seed.l, [lightBg, lightSurf], 4.5, -1);
  const darkHi = toneWithContrast(seed, seed.l, [darkBg, darkSurf], 4.5, 1);

  const light: ThemeTokens = {
    bg: lightBg,
    surf: lightSurf,
    line: tintNeutral(neutralBase.light.line, seed),
    line2: tintNeutral(neutralBase.light.line2, seed),
    fg: tintNeutral(neutralBase.light.fg, seed),
    muted: tintNeutral(neutralBase.light.muted, seed),
    soft: tintNeutral(neutralBase.light.soft, seed),
    hi: lightHi,
    brand,
    hero,
    "brand-fg": brandFg,
    "brand-tint": tint,
    lane: mix(lightHi, 9),
    scrim: mix(tintNeutral(neutralBase.light.fg, seed), 45)
  };
  const dark: ThemeTokens = {
    bg: darkBg,
    surf: darkSurf,
    line: darkTone("line"),
    line2: darkTone("line2"),
    fg: darkTone("fg"),
    muted: darkTone("muted"),
    soft: darkTone("soft"),
    hi: darkHi,
    brand: darkBrand,
    hero: darkHero,
    "brand-fg": "#ffffff",
    "brand-tint": darkTint,
    lane: mix(darkHi, 7),
    scrim: "rgb(0 0 0 / 0.62)"
  };
  return { light, dark };
};

/**
 * The derivation's version, saved with the palette CSS; the head script in src/app.html applies
 * only a palette of this version, so a change to the rules never keeps an old saved palette.
 */
export const PALETTE_VERSION = 5;

const declarations = (tokens: ThemeTokens): string =>
  themeTokenNames.map((name) => `--${name}:${tokens[name]};`).join("");

/**
 * The palette as CSS that overrides the default tokens in src/app.css. `:root:root` outranks
 * them wherever the style element sits.
 */
export const paletteCss = (palette: ThemePalette): string =>
  `:root:root{${declarations(palette.light)}}:root:root.dark{${declarations(palette.dark)}}`;

/** The accent tokens a `.palette-scope` element (src/app.css) takes from another color. */
const scopedTokenNames = ["hi", "brand", "hero", "brand-fg", "brand-tint", "lane"] as const;

/**
 * Inline style for a `.palette-scope` element: inside it the accents follow `palette` (a
 * character's page in that character's color) while the neutrals stay the visitor's theme.
 */
export const scopedPaletteStyle = (palette: ThemePalette): string =>
  scopedTokenNames
    .map((name) => `--${name}-light:${palette.light[name]};--${name}-dark:${palette.dark[name]}`)
    .join(";");

/** Whether two colors are close enough to be confused (the theme and the "now" accent). */
export { colorDistance } from "./color.js";

/** The "now" accents (`--now` in src/app.css), in the order the settings list them. */
export const accentColors = { rose: "#e6005a", coral: "#ff4d3d", amber: "#ffb224" } as const;
export type Accent = keyof typeof accentColors;

/** The accent that stands out most from a theme color: the farthest of the three (first on a tie). */
export const autoAccent = (seedHex: string): Accent => {
  let best: Accent = "rose";
  let bestDistance = -1;
  for (const accent of Object.keys(accentColors) as Accent[]) {
    const distance = colorDistance(accentColors[accent], seedHex);
    if (distance > bestDistance) {
      best = accent;
      bestDistance = distance;
    }
  }
  return best;
};

/** The browser chrome color (`<meta name="theme-color">`) for a palette and mode. */
export const chromeColor = (palette: ThemePalette, dark: boolean): string =>
  dark ? palette.dark.brand : palette.light.brand;

/** Contrast pairs the palette guarantees, for tests and for checking a visitor's color. */
export const guaranteedPairs = (tokens: ThemeTokens) =>
  [
    { text: tokens["brand-fg"], on: tokens.brand, min: 4.5 },
    { text: tokens["brand-fg"], on: tokens.hero, min: 4.5 },
    { text: tokens["brand-tint"], on: tokens.brand, min: 3 },
    { text: tokens["brand-tint"], on: tokens.hero, min: 3 },
    { text: tokens.hi, on: tokens.bg, min: 4.5 },
    { text: tokens.hi, on: tokens.surf, min: 4.5 },
    { text: tokens.fg, on: tokens.bg, min: 7 },
    { text: tokens.fg, on: tokens.surf, min: 7 },
    { text: tokens.muted, on: tokens.bg, min: 4.5 },
    { text: tokens.muted, on: tokens.surf, min: 4.5 }
  ] as const;

export { contrast };
