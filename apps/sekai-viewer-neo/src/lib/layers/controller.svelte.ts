import { navigate } from "#lib/navigate.js";
import { page } from "$app/state";
import {
  readLayerStack,
  stackWithLayer,
  stepsBackTo,
  type LayerEntry,
  type LayerId
} from "./layers.js";

let nextKey = 0;

/** The open layers of the current history entry, bottom first. */
export const currentLayers = (): LayerEntry[] => readLayerStack(page.state);

/** Opens `id` on top: a new history entry, so Back closes it. */
export const openLayer = (id: LayerId): void => {
  const stack = currentLayers();
  const next = stackWithLayer(stack, id, `${id}-${Date.now()}-${nextKey++}`);
  if (next === null) return;
  if (next.length < stack.length) history.go(-(stack.length - next.length));
  else navigate(page.url.href, { state: { layers: next }, shallow: true });
};

/** Closes layers until `depth` remain (0: all), by stepping back through history. */
export const closeLayersTo = (depth: number): void => {
  const steps = stepsBackTo(currentLayers(), depth);
  if (steps > 0) history.go(-steps);
};

/** Closes the top layer. */
export const closeTopLayer = (): void => closeLayersTo(currentLayers().length - 1);
