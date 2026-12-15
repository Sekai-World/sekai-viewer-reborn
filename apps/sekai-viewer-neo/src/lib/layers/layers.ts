// Layers stack over the page (DESIGN.md › Layers). The stack lives in the history entry's state
// (SvelteKit shallow routing), so Back closes the top layer and a reload keeps the stack.

/** Every layer the site can open, with how it is presented and the key of its title. */
export const layerRegistry = {
  settings: { presentation: "full", titleKey: "settings.title" },
  shortcuts: { presentation: "sheet", titleKey: "shortcuts.title" }
} as const satisfies Record<string, { presentation: LayerPresentation; titleKey: string }>;

/**
 * `sheet`: a bottom sheet on phones, a side panel on desktops; the page stays in view.
 * `full`: the whole screen on phones, the content area on desktops.
 */
export type LayerPresentation = "sheet" | "full";
export type LayerId = keyof typeof layerRegistry;

export type LayerEntry = {
  readonly id: LayerId;
  /** Unique per opening, so the same layer opened twice animates as two. */
  readonly key: string;
};

export const isLayerId = (value: unknown): value is LayerId =>
  typeof value === "string" && Object.hasOwn(layerRegistry, value);

/** The stack from a history state, dropping anything this release does not know. */
export const readLayerStack = (state: App.PageState | undefined): LayerEntry[] =>
  (state?.layers ?? []).filter(
    (entry): entry is LayerEntry =>
      typeof entry === "object" &&
      entry !== null &&
      isLayerId(entry.id) &&
      typeof entry.key === "string"
  );

/**
 * The stack after opening `id`. A layer already open comes back to the top instead of being
 * stacked twice: everything above it closes. `null`: it is the top layer already.
 */
export const stackWithLayer = (
  stack: readonly LayerEntry[],
  id: LayerId,
  key: string
): LayerEntry[] | null => {
  const index = stack.findIndex((entry) => entry.id === id);
  if (index === stack.length - 1 && index >= 0) return null;
  if (index >= 0) return stack.slice(0, index + 1);
  return [...stack, { id, key }];
};

/** How many history steps back reach the stack with only the first `depth` layers. */
export const stepsBackTo = (stack: readonly LayerEntry[], depth: number): number =>
  Math.max(0, stack.length - Math.max(0, depth));
