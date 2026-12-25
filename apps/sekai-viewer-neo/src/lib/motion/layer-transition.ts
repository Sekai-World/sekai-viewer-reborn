import { cubicIn, quintOut } from "svelte/easing";
import type { TransitionConfig } from "svelte/transition";
import type { LayerPresentation } from "#lib/layers/layers.js";

export type LayerMotion = {
  readonly presentation: LayerPresentation;
  readonly desktop: boolean;
  readonly reduced: boolean;
  /** How much longer the movement takes (settings › Animation speed). */
  readonly scale?: number;
  /** Where a drag left the layer, in px down from its resting place; the exit starts there. */
  readonly dragOffset?: () => number;
};

// Desktop views replace the content in place. Phone sheets and full-screen layers rise from
// the bottom edge and leave from the drag position. The gallery handles its own transitions.

export const layerIn = (_node: Element, motion: LayerMotion): TransitionConfig => {
  if (motion.reduced || motion.desktop) return { duration: 0 };
  return {
    duration: 360 * (motion.scale ?? 1),
    easing: quintOut,
    css: (t) => `transform: translateY(${(1 - t) * 100}%)`
  };
};

export const layerOut = (_node: Element, motion: LayerMotion): TransitionConfig => {
  if (motion.reduced || motion.desktop) return { duration: 0 };
  const from = motion.dragOffset?.() ?? 0;
  return {
    duration: 240 * (motion.scale ?? 1),
    easing: cubicIn,
    css: (t) => `transform: translateY(calc(${from}px + ${1 - t} * (100% - ${from}px)))`
  };
};
