// Drag-to-dismiss for layers on touch screens: pull the header down far or fast enough and the
// layer closes; anything less springs back.

/** Pulled at least this far (px) closes the layer. */
export const DISMISS_DISTANCE = 120;
/** Released moving down at least this fast (px/ms) closes it, however short the pull. */
export const DISMISS_VELOCITY = 0.5;

/** Resistance above the resting place: the layer follows an upward pull only a little. */
export const dragOffsetFor = (dy: number): number => (dy >= 0 ? dy : -Math.sqrt(-dy) * 2);

export const shouldDismiss = (dy: number, velocity: number): boolean =>
  dy >= DISMISS_DISTANCE || (dy > 16 && velocity >= DISMISS_VELOCITY);
