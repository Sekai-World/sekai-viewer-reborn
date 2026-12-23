// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dragScroll } from "./drag-scroll.js";

const root = document.documentElement;
const scrollTo = vi.fn();
let node: HTMLElement;
let link: HTMLElement;
let stop: () => void;

/** jsdom has no PointerEvent: a mouse event with the fields the scroller reads. */
const pointer = (type: string, x: number, at = 0, fields: Record<string, unknown> = {}): Event => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x });
  for (const [key, value] of Object.entries({
    pointerType: "mouse",
    pointerId: 1,
    buttons: 1,
    timeStamp: at,
    ...fields
  })) {
    Object.defineProperty(event, key, { value });
  }
  link.dispatchEvent(event);
  return event;
};
const click = (detail = 1): MouseEvent => {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, detail });
  link.dispatchEvent(event);
  return event;
};

beforeEach(() => {
  root.dataset.motion = "full";
  node = document.createElement("div");
  link = document.createElement("a");
  node.append(link);
  document.body.append(node);
  node.scrollLeft = 100;
  node.scrollTo = scrollTo;
  node.setPointerCapture = vi.fn();
  scrollTo.mockClear();
  stop = dragScroll(node);
});

afterEach(() => {
  stop();
  delete root.dataset.motion;
  document.body.replaceChildren();
});

describe("dragScroll", () => {
  it("moves the content with the mouse and swallows the click that ends the drag", () => {
    pointer("pointerdown", 200);
    pointer("pointermove", 170, 10);
    expect(node.scrollLeft).toBe(130);
    expect(node.dataset.dragging).toBe("");
    pointer("pointerup", 170, 500);
    expect(node.dataset.dragging).toBeUndefined();
    expect(click().defaultPrevented).toBe(true);
    // the next click is one of its own
    expect(click().defaultPrevented).toBe(false);
  });

  it("leaves a press that hardly moves a click", () => {
    pointer("pointerdown", 200);
    pointer("pointermove", 197, 10);
    pointer("pointerup", 197, 20);
    expect(node.scrollLeft).toBe(100);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(click().defaultPrevented).toBe(false);
  });

  it("forgets a press that was let go outside", () => {
    pointer("pointerdown", 200);
    pointer("pointermove", 120, 10, { buttons: 0 });
    pointer("pointermove", 100, 20);
    expect(node.scrollLeft).toBe(100);
  });

  it("lets Enter open a note after a drag that sent no click", () => {
    pointer("pointerdown", 200);
    pointer("pointermove", 170, 10);
    pointer("pointerup", 170, 500);
    expect(click(0).defaultPrevented).toBe(false);
    expect(click().defaultPrevented).toBe(false);
  });

  it("glides on when let go in motion", () => {
    pointer("pointerdown", 200);
    pointer("pointermove", 180, 10);
    pointer("pointermove", 160, 20);
    pointer("pointerup", 160, 30);
    // 40 px dragged, then 2 px/ms for 220 ms
    expect(scrollTo).toHaveBeenCalledWith({ left: 140 + 440, behavior: "smooth" });
  });

  it("stays where it is after a rest, or with animations off", () => {
    pointer("pointerdown", 200);
    pointer("pointermove", 160, 20);
    pointer("pointerup", 160, 200);
    root.dataset.motion = "none";
    pointer("pointerdown", 200, 300);
    pointer("pointermove", 160, 320);
    pointer("pointerup", 160, 330);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("leaves touch and the other mouse buttons to the browser", () => {
    pointer("pointerdown", 200, 0, { pointerType: "touch" });
    pointer("pointermove", 100, 10, { pointerType: "touch" });
    pointer("pointerdown", 200, 20, { button: 2 });
    pointer("pointermove", 100, 30);
    expect(node.scrollLeft).toBe(100);
  });

  it("keeps links from starting the browser's own drag", () => {
    expect(pointer("dragstart", 0).defaultPrevented).toBe(true);
  });

  it("stops listening when removed", () => {
    stop();
    pointer("pointerdown", 200);
    pointer("pointermove", 100, 10);
    expect(node.scrollLeft).toBe(100);
  });
});
