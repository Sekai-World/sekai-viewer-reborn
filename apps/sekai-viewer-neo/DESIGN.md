# Sekai Viewer Neo — Design

This file is the design contract of `apps/sekai-viewer-neo`. Neo code conforms to it; when a
change needs something this file does not allow, change this file first, in the same pull
request. The repository root `DESIGN.md` and `docs/content-site-ui-conventions.md` do not apply
to Neo, and Neo uses neither daisyUI nor the components of `@platform/ui-shell` (only its
non-visual helpers: `env-url`, `shared-settings`, `character-colors`, `i18n-pending.css`).

## Principles

- **One site.** Everything the viewer offers lives under five entries: Now, Find, Characters,
  Library, Me. Tools and readers open as layers over the page you came from, not as other
  sites.
- **The game's language, drawn by us.** Project Sekai motifs (the lanes of the playfield, the
  judgment line as "now", notes as timeline items, framed cards) are drawn with CSS and SVG.
  Never ship game UI assets as decoration.
- **Plain, purposeful copy.** No filler, no invented content. A page that is not built yet
  says so in one line. No explanatory lines by default: a control, link or list carries a muted
  line under it only when its name cannot say something the visitor needs (a non-obvious
  condition, a calculation's assumptions, what a destructive action deletes, why an option is
  off). No "tap X to…" for ordinary controls, no "saved on this device" notes, no subtitle that
  repeats the title. Errors and empty states say what happened in one line.
- **Fast to operate with a thumb, a mouse or a keyboard.** Every action is reachable by touch
  (44 px targets), pointer and keyboard, and every motion can be turned off.

## Color

Tokens live in `src/app.css` and switch with the `dark` class on `<html>`. Use the Tailwind
names (`bg-surf`, `text-muted`, `border-line`…), never raw hex values in markup. The values
below are the default theme (Hatsune Miku); every theme color derives its own (see Theme
color).

| Token        | Light     | Dark      | Use                                                  |
| ------------ | --------- | --------- | ---------------------------------------------------- |
| `bg`         | `#f3f8f7` | `#0b1413` | Page background                                      |
| `surf`       | `#ffffff` | `#12201e` | Rows, panels, layers                                 |
| `line`       | `#d6e4e1` | `#1e3431` | Dividers; lists are 1 px gaps over `line`            |
| `line2`      | `#b5ccc8` | `#2c4844` | Control borders                                      |
| `fg`         | `#0f2724` | `#e8f4f2` | Text                                                 |
| `muted`      | `#5a706c` | `#8fa8a4` | Secondary text, meta                                 |
| `hi`         | `#008074` | `#33ccbb` | Highlight on `bg`/`surf`: icons, ticks, focus, hover |
| `brand`      | `#008579` | `#00635a` | Brand bar, the chosen option, the current entry      |
| `hero`       | `#00756a` | `#00544b` | Hero blocks                                          |
| `brand-tint` | `#5decda` | `#5decda` | "VIEWER" in the wordmark, text on `brand`            |
| `now`        | `#e6005a` |           | "Happening now" only: countdowns, ON AIR, new marks  |

- The theme color is the brand. `now` is the only other strong color and means "live right now";
  it is rose (`#e6005a`), coral (`#ff4d3d`) or amber (`#ffb224`), never derived from the theme
  color (see Theme color).
- Unit and character colors appear only as ticks (a 6 px bar or a ring), never as fills
  behind text.
- Text on `brand` is white; text never sits on `now`.

### Theme color

Settings › Appearance › Theme color: any of the 26 characters' colors (the game's own
`colorCode`, from `@platform/ui-shell/character-colors`), grouped by unit, or a color of the
visitor's own (color picker or hex code). The default is Hatsune Miku (`#33ccbb`).

- `derivePalette()` (`src/lib/theme/palette.ts`) makes every color token from the chosen seed,
  in OKLCH, keeping its hue:
  - `brand` and `hero`: the seed darkened until white text reads on it (4.5:1; dark mode 7:1),
    so a light seed such as Len's yellow becomes a deep tone of itself.
  - `brand-tint`: the seed's bright tone (at least its own lightness) for marks and large text
    on `brand` (3:1).
  - `hi`: the seed at the nearest lightness that reaches 4.5:1 on `bg` and `surf`.
  - Neutrals keep their lightness and take the seed's hue at a low chroma (grey for a grey
    seed).
- `palette.test.ts` checks the contrasts for all 26 colors and extreme custom colors in both
  modes, and that `src/app.css` ships the default palette.
- The choice is this site's own (`localStorage` `neo_theme`); the derived CSS is saved too
  (`neo_theme_css`) so the head script applies it before first paint.
- The `now` accent defaults to Auto: of rose, coral and amber, the one farthest from the theme
  color (`autoAccent()`, OKLab distance), so "happening now" always stands apart from the brand.
  For the default theme that is rose; the nearest any character gets is Akito's orange, 0.19 from
  rose. The saved theme CSS carries the Auto accent, so the head script sets it before first
  paint. The visitor can pin one instead (`localStorage` `neo_accent`); a pinned accent close to
  the theme color says so in its option.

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
  (built into `chamfer`). It also cuts a 1 px edge off at the corners, so `chamfer` draws the
  cut edges in the ring's color (`ring-*`); a bordered chamfer sets `--chamfer-edge`.
- Lists are rows separated by 1 px of `line` (`gap-px` over `bg-line`), inside a 1 px border.
- The playfield `lanes` pattern (vertical lines every 48 px) backs heroes and empty states.

## Layout

| Width          | Shell                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------- |
| < 1024 px      | Brand bar (56 px) that scrolls away; fixed **dock** at the bottom                                    |
| ≥ 1024 px (lg) | Sticky header (`--shell-top`, 72 px) with the search field; left navigation (`--shell-left`, 200 px) |

- The **dock** holds the five entries, in thumb reach, at a fixed height. It has no search row:
  Find is its own entry and its page opens with the search field at the top.
- Content pads by `--dock-space` on phones so the dock never covers it; everything respects
  the safe-area insets. A page's own bottom bar (the reader's footer) sticks just above the dock
  (`bottom: var(--dock-space)`), and to the window's bottom from `lg`.
- No page titles are added where the content already says what the page is.
- A card list shows 24 cards at a time, on every page (`CARD_PAGE_SIZE`,
  `src/lib/card-paging.ts`); "Show more" adds 24 more. 24 fills whole rows of 2, 3, 4, 6
  and 8 columns.

## Navigation

| Entry      | Path          | Key |
| ---------- | ------------- | --- |
| Now        | `/`           | `1` |
| Find       | `/find`       | `2` |
| Characters | `/characters` | `3` |
| Library    | `/library`    | `4` |
| Me         | `/me`         | `5` |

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
- On touch screens, dragging a layer's header down closes it (≥ 120 px, or a quick flick
  released while still moving); a shorter pull springs back. A sheet's body does the same
  once it is scrolled to the top: pulling further down, also in the touch that scrolled it
  back up, moves the sheet instead of the content (not from inside something scrolled down,
  a sideways swipe, or a slider or text field). The close button is always there too.
- Covered layers step back (phones: scale 0.94 and up 8 px; desktop panels: 24 px left).

### Content layers

Game content opens as a layer with **its own URL**, which shows in the address bar while the
layer is on top. The same URL visited directly renders the same view as a full page, so every
link can be shared.

| Layer        | Kind    | URL                                                            |
| ------------ | ------- | -------------------------------------------------------------- |
| Card         | `sheet` | `/card/<region>/<id>`                                          |
| Event        | `sheet` | `/event/<region>/<id>` (`?tab=rank`, `bonus`, `pick`, `story`) |
| Song         | `sheet` | `/music/<region>/<id>`                                         |
| Gacha        | `sheet` | `/gacha/<region>/<id>`                                         |
| Gacha pool   | `sheet` | `/gacha/<region>/<id>/pool`                                    |
| Virtual Live | `sheet` | `/live/<region>/<id>`                                          |
| Story reader | `full`  | `/story/<region>/<kind>/<key>` (event, card, unit, character)  |
| Model viewer | `full`  | `/model/card-<id>`, `/model/character-<id>`                    |

- Links to content use `LayerLink` (`src/lib/views`): a plain click opens the layer, a
  modified click (new tab) follows the URL. Its data is the page's own load, fetched with
  `preloadData` (also on hover or focus, ahead of the click).
- The card layer ends with its actions in one row of chips, short words only: Owned, Compare,
  Favorite (filled while on; the words stay), then "<name>'s cards", which opens the
  character's card list. Side stories use the same chips.
- The layer opens at once, before its data is in. Until then its body shows the page-change
  effect the visitor chose (`LayerLoading.svelte`): with the panel wipe, the panel with the
  layer's name fills the body, its stripes running and the bar under the name sweeping, and
  sweeps off once the content is in (0.4 s at least, so it never just flashes; the content's
  blocks rise as it leaves); otherwise the thin running bar along the top of the body over a
  placeholder, for as long at least.
- A view's own choices (a tab, a difficulty, the trained art) live in its URL query and change
  it in place, without a new history entry.
- The page under the layers keeps its own URL in the history entry: everything about the page
  (navigation highlight, header search) reads `pageUrl()`, never the address bar.
- A reload shows the top layer's URL as the page, and drops the layers it now covers.

### Reader and model viewer

- Reader modes: Text, Stage and, from 64rem, Side by side (the reader header's segmented
  control; saved in `localStorage` `neo_reader`; Side by side becomes Stage on narrow screens).
  Stage plays the chapter with `@platform/live2d-story-player` in a 16:9 box as large as the
  window allows (edge to edge on phones); a tap, Space or Enter goes on, ← → step lines. Under
  it: previous and next line, the line count, Skip (after asking, it plays the rest silently and
  ends the chapter, or stops before a movie ahead, as the game does), Hide (the
  text box; a tap brings it back), the log (the lines so far; choosing one plays from it, its
  speaker button replays the line's voice) and full screen. As in the game, a tap while Auto is
  on stops Auto, Auto is kept (`neo_reader`; it starts on its own only on the stage), Fast (a
  footer chip; the game's skip mode: moves at half time, text at once, no voices, going on by
  itself) stops on a tap, and Continuous (a footer chip on the stage) opens the next chapter when
  one ends. The stage follows the game client's own timings and rules (see the workspace
  `docs/game-data-knowledge/stories-virtual-live-mysekai.md`). Full screen
  covers the window (the browser's own full screen where it has one, landscape locked where it
  can), with the count, Auto, Voice, Log, Hide, Skip and close over the stage; on a touch screen
  held upright the stage turns sideways to fill it. Esc closes the Skip question, brings hidden
  text back, closes the log, then full screen, before it closes the reader.
  Side by side keeps the text left and a sticky stage right: choosing a line plays the stage
  from it, and the stage's line is the reader's current line (highlighted, scrolled to, saved as
  reading progress). Pixi, Howler and Cubism load only when a stage opens; the stage is
  destroyed and its sound stops when the layer closes or the chapter or mode changes. A failure
  (missing files, no WebGL) offers "Read the text". Animations Off turns off the text animation.
- Model viewer: Live2D and chibi share one full layer that fills the window: the name and
  costume with the kind choice on top; from 56rem (the view's width) the motion and expression
  lists left (with a filter), the stage in the middle, and the costume, background, zoom, Save
  and Copy link right; narrower, the stage fills the screen over a panel with one chip row per
  list (one set at a time, the set chosen in front), Costume (a sheet), Transparent and Save.
  Motions, expressions and chibi animations are grouped by their set and named by their
  gesture (`model-labels.ts`: `w-cute11-tilthead` is "tilthead · 11" under "cute"; a unit's
  face set takes the unit's name); costumes are named from their asset words ("School uniform
  01", "Leo/need April Fools 2026"), the current (`v2_`) models first and the first-generation
  ones under their own heading. Drag moves a model, two fingers or the wheel zoom, double-click
  resets; full screen where the browser has it. For Live2D the left column switches between
  Motions and Parameters (on phones, Params opens a sheet over the lower stage, and Transparent
  is an icon): every model parameter as a slider, grouped by body part (`groupParameters`:
  head, eyes, brows, mouth, face, body, arms and hands, hair and clothes, other; the models
  have no display names, so a slider is named from its ID, `ParamEyeLOpen` → "Eye L Open";
  generated `…_ArtMesh<n>` physics chains are left out), following the motion until moved;
  a moved one holds its value over motions and physics until its reset or Reset all, and a new
  model starts free. The character's avatar and name in the header open a picker of every
  character by unit; choosing one opens that character's model with the same kind and
  background. Models belong to characters, not cards
  (neither the Live2D list nor `costume2ds` names a card), so the character page opens it and
  the card layer does not; `/model/card-<id>` still opens that card's character. From 64rem a third choice, Side by side,
  shows both stages in a row, each with its own motion picker (the expression is Live2D's); the
  costume, background, zoom and Save cover both, and Save writes one PNG, Live2D on the left.
  The choice is in the URL (`kind=both`, `chibimotion`); whether Side by side opens by default
  is remembered (`localStorage` `neo_model`). Below 64rem the viewer shows the single view it
  came from. Each stage frees its Pixi app when its model changes or it leaves
  (`src/lib/views/model/stage-slot.svelte.ts`).

### Settings

- One full layer, six groups (server and language, spoilers, appearance, animations, time
  and reminders, local data) plus keyboard and about. Changes apply at once.
- From lg the layer has three columns: the section list (the section in view is marked; a
  click scrolls to it) with the count of changed settings and "Restore defaults" (confirms,
  then resets every setting, the server included; the interface language and local data stay),
  the settings, and a live preview built from the server's public schedule. Phones keep one
  column.
- Reminders (Time and reminders): an event ends in 1 hour (viewed events only; on), the oshi's
  birthday at midnight (on), the oshi's new card at release (off), and virtual live shows the
  visitor asked to be reminded of (off). They are browser notifications shown only while a tab
  of the site is open (no push server); one missed by under 15 minutes still shows when a tab
  opens, and each shows once across reloads and tabs (`neo_reminders_shown`). Data comes from
  the public, edge-cached `/api/schedule/<region>` plus local data (`src/lib/reminders`).
  Saved in localStorage: `neo_reminders`.

## Motion

Neo moves like the game: expressive, rhythmic, a little showy. The rule is cost, not taste:
every effect must stay cheap (below), and every effect follows settings › Animations (see Levels).
Tokens are in `src/app.css`; effects live in `src/lib/motion`.

| Token             | Value                              | Use                                              |
| ----------------- | ---------------------------------- | ------------------------------------------------ |
| `--dur-press`     | 110 ms                             | Press-down                                       |
| `--dur-quick`     | 180 ms                             | Color and opacity changes, release               |
| `--dur-layer`     | 320 ms                             | Layer movement, sliding marks                    |
| `--dur-page`      | 280 ms                             | Page transitions                                 |
| `--dur-hit`       | 380 ms                             | Tap hit effects                                  |
| `--dur-wipe`      | 480 ms                             | Page-change wipe                                 |
| `--stagger`       | 40 ms                              | Delay between items revealed one after another   |
| `--m-ease-out`    | `cubic-bezier(0.2, 0.8, 0.2, 1)`   | Things arriving                                  |
| `--m-ease-in`     | `cubic-bezier(0.4, 0, 1, 1)`       | Things leaving                                   |
| `--m-ease-spring` | `cubic-bezier(0.34, 1.3, 0.64, 1)` | Marks that settle (chosen option, current entry) |

### Effects

- **Launch** (`src/app.html`, inline so it plays before anything else loads): on every load
  (Standard), or once per browser session (`sessionStorage` `neo_intro_seen`) when the
  visitor's own effects say so (see Levels). A panel in the theme color with
  slanted stripes fills the screen; four lanes rise and the judgment line draws; a note falls
  onto it and bursts; SEKAI and VIEWER slam in from either side; at ≈ 1 s the panel leaves to
  the left along its slanted edge, and the page's own entrance (rising blocks, wordmark
  letters), held until then, plays as it is uncovered. The page loads underneath the whole
  time, and the panel doubles as the loading screen: if the page is not ready at ≈ 1 s
  (the layout sends `neo:ready` once it has started and shown its language), the stripes run
  and notes keep falling onto the line until it is, for 10 s at most. Without scripts it leaves
  at ≈ 1.6 s. Any key or tap skips it (≈ 0.2 s). It is decoration only: `aria-hidden`, no focus.
- **Page changes** (`PageSweep.svelte`, timed by `src/lib/motion/page-sweep.svelte.ts`): a
  chamfered panel in the theme color, with slanted stripes, bright edges and the
  destination's name sweeps across the content area toward the entry chosen (later entry:
  from the left; earlier entry or Back: from the right). It starts the moment the visitor
  chooses, before the next page has loaded, and covers the area in 40 % of `--dur-wipe`; it
  holds while the page loads (half of `--dur-wipe` at least, so even a page that is ready at
  once shows the panel long enough to read its name), and the pages swap beneath it. If loading takes
  over ≈ 0.35 s more, the panel shows that it waits: its stripes run and a bar under the name
  sweeps back and forth. Once the new page is in place, the panel sweeps off (42 %) and the
  new page's blocks (`data-reveal`), held while it covered them, rise one after another
  (`--stagger`, at most 8). Another choice while it covers retargets it (new name, no new
  sweep). It gives up after 15 s. The content area reports `aria-busy` while covered. With
  slide or fade, for a change that only alters the query, and while the page's data reloads
  for a new server, a new language or reset settings (`trackLoad`), a thin bar runs along
  the top of the content area from the moment it starts, for 0.35 s at least (a still bar
  with reduced motion). The header, navigation and dock stay; the current-entry mark glides
  to its new place and its label pops with a spring. Opening or closing a layer is not a page
  change: no wipe and no bar (a content layer shows its own loading, see Content layers).
- **New results on the same page** (Library, Find, Characters): the filter, chip, tab or
  character tapped shows as chosen at once (the controls read the address being loaded,
  `pendingUrl`), so a second tap builds on the first; the results under them
  (`data-results`) dim until the new ones are in.
- **Tap hits** (`hit` action): pressing a navigation entry, a choice or a primary button
  bursts a ring and four diamond shards from the point of contact, like hitting a note. One
  short-lived element per tap, at most 6 at once.
- **Falling notes**: lane backgrounds (`NoteLanes.svelte`) drop short notes down their lanes
  in a loop, at most 8 at once; they pause off screen and in background tabs.
- **Theme changes** spread the new theme in a circle from the control that changed it.
- **Wordmark**: its letters slide in from a slant on the first load; hovering or focusing it
  sweeps a glint across "VIEWER".
- **Layers** rise from the bottom on phones (360 ms) and slide in from the right on desktops
  (320 ms); exits are quicker (≈ 220 ms) and ease in. A dragged layer leaves from where the
  finger let go. On entry, the top line draws from the left and the layer's blocks rise one
  after another; the close button turns on hover.
- **Search focus**: a judgment line sweeps under the field and the `/` key hint pops away.
- **Scroll**: the phone brand bar drifts and fades as it scrolls away, and blocks marked
  `data-scroll-reveal` rise as they enter the view. Both use scroll-driven CSS animations
  (no script) where the browser supports them, and stay still where it does not.
- **Press feedback** (`press` utility): shrink to 0.96 while held, spring back on release.
- **Choices**: the chosen mark of a segmented control slides to the new option.

### Cost rules

- Animate `transform` and `opacity` only. The exception is the theme spread (a one-off
  `clip-path` on the View Transition snapshot).
- No blur, no large shadows, no filters, no animated layout properties.
- Infinite animations run only while visible: they pause off screen
  (IntersectionObserver) and when the tab is hidden.
- Effects that add elements remove them when they end and cap how many run at once.
- Check with Chrome's Performance panel at 4× CPU slowdown: page changes and layers must not
  produce tasks longer than one frame.

### Levels

Settings › Animations › Level (`src/lib/motion/fx.ts`):

| Level    | Effects                                                                                                                                                                                                                                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Off      | None: every duration drops to ~0 (`data-motion="reduce"`), layers appear in place                                                                                                                                                                     |
| Subtle   | Layer movement, press feedback, sliding marks and a short fade between pages; no launch                                                                                                                                                               |
| Standard | Every effect; the launch animation on every load, as the loading screen (the default)                                                                                                                                                                 |
| Custom   | The visitor's own: launch (off / once per visit / every load), page changes (panel / slide / fade / none) and a switch for each of tap hits, falling notes, color spread, rising content, wordmark, scroll effects, layer movement and press feedback |

- Until the visitor chooses a level, it follows `prefers-reduced-motion` (Off, else
  Standard); "Follow my device's setting" returns to that. Choosing Custom starts from the
  effects of the level in use.
- **Animation speed**: 0.75× / 1× / 1.5×. Every duration and delay is multiplied by
  `--motion-scale` (4/3, 1, 2/3), in CSS and in script.
- The head script in `src/app.html` applies all of it before first paint: `data-motion`,
  `data-fx` (the switches that are on), `data-page`, `data-intro` and `--motion-scale` on
  `<html>`. Its level table must equal `levelFx` (`fx.test.ts` checks). CSS keys each effect
  to `data-fx~="…"`; script asks `fxOn()`.
- Saved in `localStorage`: `neo_motion` (level), `neo_fx` (custom effects), `neo_speed`.
- Meaning never depends on motion.

## Keyboard

- Every control is reachable with Tab in visual order; a **skip link** leads to the main
  content. The focus ring is a 2 px `hi` outline (inside the shape on chamfered elements),
  shown for keyboard focus only.
- Choices among a few options are radio groups: one tab stop, arrow keys and Home/End move and
  choose (`Segmented.svelte`).
- **Shortcuts** (desktop). Every shortcut is an established web convention or follows a visible
  order, so it means the same in every interface language; never a letter taken from an
  English word. Single keys are ignored while typing in a field and while a layer is open, and
  settings › Keyboard turns them off (WCAG 2.1.4; `localStorage` `neo_shortcuts`).

  | Keys            | Action                                                       | Basis                  |
  | --------------- | ------------------------------------------------------------ | ---------------------- |
  | `/`             | Focus the search field                                       | GitHub, YouTube        |
  | `Ctrl K` / `⌘K` | Focus the search field (also with single keys off)           | Slack, Discord, Linear |
  | `1`–`5`         | Go to an entry, in the order of the dock and side navigation | Visible order          |
  | `?`             | Show the keyboard shortcuts                                  | GitHub, Gmail, YouTube |
  | `Esc`           | Close the top layer                                          | WAI-ARIA dialog        |

  These are all the global shortcuts. A key that only makes sense in one place works only
  there and is listed in that place (for example `←` `→` for the previous and next item in a
  detail layer). The side navigation shows each entry's number on hover and focus; the shortcut
  list is a layer reachable from settings and Me.

## Touch

- Targets are at least 44 × 44 px (40 px tall inside dense groups).
- Hover styles exist only where the device can hover; nothing depends on hover.
- Every tap shows while it is held, at every animation level: a held link or control fades a
  little (`:active`, app.css), on top of the press shrink and tap hits when those are on. No
  tap highlight flash.
- Anything a tap starts that waits on the network shows it from the moment of the tap: the
  wipe, the running bar, a layer's loading panel, or the control's own busy state ("Show
  more", Save as image, a song preview or a story line's voice while it buffers).
- What a control shows changes at once; what depends on the network keeps describing the data
  it shows until the new data arrives (dimmed meanwhile): the song pick's rows keep their
  difficulty badge, and after a server change Me shows its loading state, never the previous
  server's cards.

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

## Game content

- Card thumbnails always show the frame, the stars and the attribute (`CardThumb`). Card art
  comes from the JP asset bucket first, then the card's own region (cards released only
  outside Japan).
- A 3★ or 4★ card that comes already trained (`initialSpecialTrainingStatus: "done"`,
  `trainedOnly` in `@platform/sekai-domain`) has only its trained art: thumbnails and the card
  layer always show it, with the trained stars, and the card layer offers no art choice.
- Unit filters use unit icons, not logos.
- Region-exclusive content is labeled "Exclusive", never "Limited".
- Settings › Spoilers has one switch, "Hide what isn't out on your server yet" (on by default,
  `neo_spoilers`), covering both cases below; there is no separate switch for JP content.
- Content early in the chosen server's data: lists ask the API
  for unreleased cards, songs, costumes and events too (`spoiler=true`) and show each as a
  placeholder with only its release date: no art, no name, no link (`src/lib/spoilers.ts`). An
  event counts as public from its start. A direct link still opens the item. Gachas and virtual
  lives are announced ahead in the game and stay as they are.
- JP content not out on the chosen server yet (servers other than JP): a JP card, event or song page, or its story, that the chosen server does not have yet
  (or has with a later date) folds into "Out on JP first" with "Show anyway" (`JpFirstFold`,
  `/api/available/…`). The check runs in the browser; server-rendered pages never fold.
- Game data shaping and formulas (power, skills, gacha rates, event points, schedules) live in
  `@platform/sekai-domain`, with tests; the app's loaders call it.
- Shared content parts live in `src/lib/components/content/`: `CardThumb`, `CharAvatar`,
  `Chip`, `Tabs`, `Section`, `StatTile`, `Hero`, `OnAir`.

## Local data

What the visitor collects stays on the device (`src/lib/local`, localStorage `neo_local_*`):
oshi, favorites (cards, songs, stories), owned cards, the compare list (3 cards at most),
reading progress, recently viewed, the last Find, the event planner and live reminders.
Settings › Local data exports it as a backup file and restores one by merging, never by
overwriting.

Me › My oshi is edited where it is: "+" opens a sheet with the 26 characters by unit (a tap adds
or takes out, saved at once), and each oshi has a remove button that asks once before taking it
out. Tapping an oshi's avatar still opens the character. The empty oshi box on Now opens the same sheet.
