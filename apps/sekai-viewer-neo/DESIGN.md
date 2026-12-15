# Sekai Viewer Neo — Design

This file is the design contract of `apps/sekai-viewer-neo`. Neo code conforms to it; when a
change needs something this file does not allow, change this file first, in the same pull
request. The repository root `DESIGN.md` and `docs/content-site-ui-conventions.md` do not apply
to Neo, and Neo uses neither daisyUI nor the components of `@platform/ui-shell` (only its
non-visual helpers: `env-url`, `shared-settings`, `i18n-pending.css`).

## Principles

- **One site.** Everything the viewer offers lives under five entries: Now, Find, Characters,
  Library, Me. Tools and readers open as layers over the page you came from, not as other
  sites.
- **The game's language, drawn by us.** Project Sekai motifs (the lanes of the playfield, the
  judgment line as "now", notes as timeline items, framed cards) are drawn with CSS and SVG.
  Never ship game UI assets as decoration.
- **Plain, purposeful copy.** No filler, no invented content. A page that is not built yet
  says so in one line.
- **Fast to operate with a thumb, a mouse or a keyboard.** Every action is reachable by touch
  (44 px targets), pointer and keyboard, and every motion can be turned off.

## Color

Tokens live in `src/app.css` and switch with the `dark` class on `<html>`. Use the Tailwind
names (`bg-surf`, `text-muted`, `border-line`…), never raw hex values in markup.

| Token        | Light     | Dark      | Use                                                  |
| ------------ | --------- | --------- | ---------------------------------------------------- |
| `bg`         | `#f3f8f7` | `#0b1413` | Page background                                      |
| `surf`       | `#ffffff` | `#12201e` | Rows, panels, layers                                 |
| `line`       | `#d6e4e1` | `#1e3431` | Dividers; lists are 1 px gaps over `line`            |
| `line2`      | `#b5ccc8` | `#2c4844` | Control borders                                      |
| `fg`         | `#0f2724` | `#e8f4f2` | Text                                                 |
| `muted`      | `#5a706c` | `#8fa8a4` | Secondary text, meta                                 |
| `hi`         | `#1f7568` | `#39c5bb` | Highlight on `bg`/`surf`: icons, ticks, focus, hover |
| `brand`      | `#237f71` | `#1b5f55` | Brand bar, the chosen option, the current entry      |
| `hero`       | `#1d6b5f` | `#17514a` | Hero blocks                                          |
| `brand-tint` | `#9ff0e6` |           | "VIEWER" in the wordmark, text on `brand`            |
| `now`        | `#e6005a` |           | "Happening now" only: countdowns, ON AIR, new marks  |

- Miku teal is the brand. `now` is the only other strong color and means "live right now";
  the visitor can switch it to coral (`#ff4d3d`) or amber (`#ffb224`) in settings.
- Unit and character colors appear only as ticks (a 6 px bar or a ring), never as fills
  behind text.
- Text on `brand` is white; text never sits on `now`.

## Type

- **Display** (`font-display`): Archivo, condensed (`font-stretch-62%`), weight 900. The
  wordmark, big numbers (countdowns, points), hero titles.
- **Body** (`font-sans`): the system UI font with CJK fallbacks. Headings 900, labels 700.
- **Mono** (`font-mono`): JetBrains Mono for numbers, dates, IDs, server codes and meta lines.
- Section headings carry the `tick-heading` mark (a 5 px `hi` bar).

## Shape

- Corners are square. Rounded shapes are only for color dots and avatars.
- **Tappable elements that carry state** (the current entry, the chosen option, primary
  buttons) use the symmetric **chamfer**: top-left and bottom-right corners cut 7 px
  (`chamfer` utility). Never a parallelogram slant, never pills.
- A `clip-path` would cut an outline, so chamfered elements draw their focus ring inside
  (built into `chamfer`).
- Lists are rows separated by 1 px of `line` (`gap-px` over `bg-line`), inside a 1 px border.
- The playfield `lanes` pattern (vertical lines every 48 px) backs heroes and empty states.

## Layout

| Width          | Shell                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------- |
| < 1024 px      | Brand bar (56 px) that scrolls away; fixed **dock** at the bottom                                    |
| ≥ 1024 px (lg) | Sticky header (`--shell-top`, 72 px) with the search field; left navigation (`--shell-left`, 200 px) |

- The **dock** holds the search row and the five entries, in thumb reach. The search row folds
  away while the visitor scrolls down and comes back on any scroll up; on the find page it
  stays folded because the page has its own field.
- Content pads by `--dock-space` on phones so the dock never covers it; everything respects
  the safe-area insets.
- No page titles are added where the content already says what the page is.

## Navigation

| Entry      | Path          | Key   |
| ---------- | ------------- | ----- |
| Now        | `/`           | `g n` |
| Find       | `/find`       | `g f` |
| Characters | `/characters` | `g c` |
| Library    | `/library`    | `g l` |
| Me         | `/me`         | `g m` |

`src/lib/nav.ts` is the single list; the dock, the side navigation, the shortcuts and the page
transitions read it. A path belongs to an entry when it is the entry's path or below it.

## Layers

Details (a card, an event, a song, settings…) open as **layers** over the page instead of
navigating away (`src/lib/layers`).

- **`sheet`**: a bottom sheet on phones (each deeper sheet starts 32 px lower: 40, 72,
  104 px…), a 440 px side panel on desktops. The page stays in view under a scrim.
- **`full`**: the whole screen on phones (brand bar header); on desktops it covers the content
  area only, and the header and navigation stay usable (going to another entry leaves the
  layers behind).
- The stack lives in the history entry (`page.state.layers`, shallow routing): opening a layer
  is a new history entry, **Back closes the top layer**, and a reload keeps the stack.
  Opening a layer that is already open brings it back to the top.
- Every layer header shows the way back (the page, then each layer below) as buttons that
  close to that level, and a close button. Esc closes the top layer; clicking the scrim does
  too.
- Layers are dialogs: focus moves into the layer when it opens and returns to the element that
  opened it; everything under the top layer is `inert`; the page under layers does not scroll.
- On touch screens, dragging a layer's header down closes it (≥ 120 px, or a quick flick);
  a shorter pull springs back. The close button is always there too.
- Covered layers step back (phones: scale 0.94 and up 8 px; desktop panels: 24 px left).

## Motion

Motion explains where things go; it is never decoration. Tokens are in `src/app.css`.

| Token             | Value                              | Use                                              |
| ----------------- | ---------------------------------- | ------------------------------------------------ |
| `--dur-press`     | 110 ms                             | Press-down                                       |
| `--dur-quick`     | 180 ms                             | Color and opacity changes, release               |
| `--dur-layer`     | 320 ms                             | Layer movement, sliding marks                    |
| `--dur-page`      | 280 ms                             | Page transitions                                 |
| `--m-ease-out`    | `cubic-bezier(0.2, 0.8, 0.2, 1)`   | Things arriving                                  |
| `--m-ease-in`     | `cubic-bezier(0.4, 0, 1, 1)`       | Things leaving                                   |
| `--m-ease-spring` | `cubic-bezier(0.34, 1.3, 0.64, 1)` | Marks that settle (chosen option, current entry) |

- **Page changes** use the View Transitions API: the content slides 24 px and cross-fades
  toward the entry chosen (later entry: from the right; earlier entry or Back: from the left).
  The header, navigation and dock do not move; the current-entry mark glides to its new
  place.
- **Layers** rise from the bottom on phones (360 ms) and slide in from the right on desktops
  (320 ms); exits are quicker (≈ 220 ms) and ease in. A dragged layer leaves from where the
  finger let go.
- **Press feedback** (`press` utility): shrink to 0.96 while held, spring back on release.
- **Choices**: the chosen mark of a segmented control slides to the new option.
- **Theme changes** cross-fade colors for 180 ms; nothing else animates with them.
- **Reduced motion**: settings › Animations (System / Reduced / On, default System, following
  `prefers-reduced-motion`). Reduced sets `data-motion="reduce"` on `<html>`: every duration
  drops to ~0, page transitions are skipped, layers appear in place. Meaning never depends on
  motion.
- Animate `transform` and `opacity` only; no blur, no large shadows, no animated layout
  properties except the dock's folding row.

## Keyboard

- Every control is reachable with Tab in visual order; a **skip link** leads to the main
  content. The focus ring is a 2 px `hi` outline (inside the shape on chamfered elements),
  shown for keyboard focus only.
- Choices among a few options are radio groups: one tab stop, arrow keys and Home/End move and
  choose (`Segmented.svelte`).
- **Shortcuts** (desktop; single keys without modifiers, ignored while typing in a field and
  while a layer is open):

  | Keys         | Action                          |
  | ------------ | ------------------------------- |
  | `/`          | Focus the search field          |
  | `g` + letter | Go to an entry (see Navigation) |
  | `,`          | Open settings                   |
  | `?`          | Show the keyboard shortcuts     |
  | `Esc`        | Close the top layer             |

  The side navigation shows each entry's keys on hover and focus; the shortcut list is a layer
  reachable from settings and Me.

## Touch

- Targets are at least 44 × 44 px (40 px tall inside dense groups).
- Hover styles exist only where the device can hover; nothing depends on hover.
- Taps give immediate press feedback; no tap highlight flash.

## Text and languages

- Every visible string comes from `packages/i18n-source/sekai-viewer-neo/common.json` (English
  source) or the shared catalogue (`packages/i18n-source/shared/shared.json`); `pnpm i18n:check`
  verifies the keys.
- Neo's strings are not synced to the translation repository yet; until they are, other
  languages show Neo's own strings in English. Add `sekai-viewer-neo` to
  `scripts/i18n/sync.mjs` before Neo goes to production.
- The interface language, theme mode and server use the cookies shared with the other sites;
  the accent and motion settings are Neo's own (localStorage). The inline script in
  `src/app.html` applies them before first paint.

## Game content (for the pages to come)

- Card thumbnails always show the frame, the stars and the attribute.
- Unit filters use unit icons, not logos.
- Region-exclusive content is labeled "Exclusive", never "Limited".
