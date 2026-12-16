// Card thumbnails in a grid keep one size everywhere (DESIGN.md › Game content): columns are
// capped, so a wide layer adds columns or leaves room at the row's end instead of stretching
// them past the 128 px art. Phones still fit four across at 375 px.
export const THUMB_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(4rem,4.75rem))] lg:grid-cols-[repeat(auto-fill,minmax(5rem,6rem))]";

/**
 * Item icons (MySekai materials, tools, rewards) with their name under them: capped like the
 * card grid, a little wider for the name. Phones fit four across at 375 px.
 */
export const ICON_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(4.25rem,5.5rem))] lg:grid-cols-[repeat(auto-fill,minmax(5rem,6.5rem))]";

/** MySekai fixture pictures with their name: capped at 8rem, three across on phones. */
export const FIXTURE_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(6rem,8rem))] lg:grid-cols-[repeat(auto-fill,minmax(6.5rem,8rem))]";

/** Five across (a ten-pull, a deck), each at most 6rem. */
export const THUMB_ROW_OF_5 = "grid grid-cols-[repeat(5,minmax(0,6rem))]";
