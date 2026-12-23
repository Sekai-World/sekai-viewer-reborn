// Drags a sideways scroller with the mouse; touch and trackpads scroll it by themselves. A press
// that does not move stays a click, a drag never opens what it started on, and letting go in
// motion glides on a little (with motion on).
import { motionOn } from "#lib/motion/motion-on.js";

const THRESHOLD_PX = 5;
/** How long the glide would last at the speed of the release. */
const GLIDE_MS = 220;
/** A pointer that rested this long before the release does not glide. */
const REST_MS = 60;

export const dragScroll = (node: HTMLElement): (() => void) => {
  let start: { x: number; left: number } | null = null;
  let dragging = false;
  let last = { x: 0, at: 0 };
  let speed = 0;

  const down = (event: PointerEvent): void => {
    // A drag released outside the window leaves its click unsent; the next press is a new one.
    dragging = false;
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    start = { x: event.clientX, left: node.scrollLeft };
    last = { x: event.clientX, at: event.timeStamp };
    speed = 0;
  };
  const move = (event: PointerEvent): void => {
    // Let go outside the scroller before it had the pointer: no release came.
    if ((event.buttons & 1) === 0) start = null;
    if (!start) return;
    const by = event.clientX - start.x;
    if (!dragging) {
      if (Math.abs(by) < THRESHOLD_PX) return;
      dragging = true;
      node.setPointerCapture(event.pointerId);
      node.dataset.dragging = "";
    }
    node.scrollLeft = start.left - by;
    const passed = event.timeStamp - last.at;
    if (passed > 0) speed = (event.clientX - last.x) / passed;
    last = { x: event.clientX, at: event.timeStamp };
  };
  const up = (event: PointerEvent): void => {
    if (start && dragging && motionOn() && event.timeStamp - last.at < REST_MS) {
      node.scrollTo({ left: node.scrollLeft - speed * GLIDE_MS, behavior: "smooth" });
    }
    start = null;
    delete node.dataset.dragging;
  };
  const click = (event: MouseEvent): void => {
    // A drag let go outside may send no click; one from the keyboard (detail 0) is never its end.
    const ends = dragging && event.detail > 0;
    dragging = false;
    if (!ends) return;
    event.preventDefault();
    event.stopPropagation();
  };
  // Links would start the browser's own drag.
  const nativeDrag = (event: Event): void => event.preventDefault();

  node.addEventListener("pointerdown", down);
  node.addEventListener("pointermove", move);
  node.addEventListener("pointerup", up);
  node.addEventListener("pointercancel", up);
  node.addEventListener("click", click, true);
  node.addEventListener("dragstart", nativeDrag);
  return () => {
    node.removeEventListener("pointerdown", down);
    node.removeEventListener("pointermove", move);
    node.removeEventListener("pointerup", up);
    node.removeEventListener("pointercancel", up);
    node.removeEventListener("click", click, true);
    node.removeEventListener("dragstart", nativeDrag);
  };
};
