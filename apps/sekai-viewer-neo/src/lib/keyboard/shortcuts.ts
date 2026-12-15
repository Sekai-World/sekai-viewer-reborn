import { navEntries, type NavId } from "#lib/nav.js";
import type { LayerId } from "#lib/layers/layers.js";

// Desktop keyboard shortcuts (DESIGN.md › Keyboard). Single keys without modifiers, ignored
// while the visitor types, so they never take a key a text field or the browser needs.

export type ShortcutAction =
  | { readonly type: "focus-search" }
  | { readonly type: "go"; readonly id: NavId }
  | { readonly type: "open-layer"; readonly id: LayerId };

export type ShortcutKey = {
  readonly key: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  /** The event comes from a text field, a select or an editable element. */
  readonly typing: boolean;
};

/** How long `g` waits for the second key. */
export const SEQUENCE_TIMEOUT_MS = 1200;

/** The shortcut list the help layer shows, in its order. */
export const shortcutList: readonly {
  readonly keys: readonly string[];
  readonly labelKey: string;
}[] = [
  { keys: ["/"], labelKey: "shortcuts.focusSearch" },
  ...navEntries.map((entry) => ({ keys: ["g", entry.key], labelKey: entry.labelKey })),
  { keys: [","], labelKey: "settings.title" },
  { keys: ["?"], labelKey: "shortcuts.title" },
  { keys: ["Esc"], labelKey: "shortcuts.closeLayer" }
];

/** Whether a keyboard event target takes text, so shortcuts must leave its keys alone. */
export const isTypingTarget = (target: EventTarget | null): boolean => {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (!(target instanceof HTMLInputElement)) return false;
  return !["button", "checkbox", "radio", "range", "reset", "submit", "color"].includes(
    target.type
  );
};

/**
 * A matcher with the `g` prefix state. `match` returns the action of a key, or null; `now` is
 * the event time in milliseconds.
 */
export const createShortcutMatcher = () => {
  let pendingSince: number | null = null;

  const match = (input: ShortcutKey, now: number): ShortcutAction | null => {
    if (input.typing || input.ctrlKey || input.metaKey || input.altKey) {
      pendingSince = null;
      return null;
    }
    const key = input.key.length === 1 ? input.key.toLowerCase() : input.key;

    if (pendingSince !== null && now - pendingSince <= SEQUENCE_TIMEOUT_MS) {
      pendingSince = null;
      const entry = navEntries.find((candidate) => candidate.key === key);
      return entry ? { type: "go", id: entry.id } : null;
    }
    pendingSince = null;

    switch (input.key) {
      case "/":
        return { type: "focus-search" };
      case ",":
        return { type: "open-layer", id: "settings" };
      case "?":
        return { type: "open-layer", id: "shortcuts" };
      case "g":
      case "G":
        pendingSince = now;
        return null;
      default:
        return null;
    }
  };

  return { match };
};
