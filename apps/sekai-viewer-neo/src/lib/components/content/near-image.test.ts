// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { nearImage, observeNearImage } from "./near-image.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function viewport() {
  type Entry = Pick<IntersectionObserverEntry, "target" | "isIntersecting">;
  const observe = vi.fn();
  const unobserve = vi.fn();
  let emit: (entries: Entry[]) => void;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(notify: typeof emit, options: IntersectionObserverInit) {
        expect(options.rootMargin).toBe("120px 0px");
        emit = notify;
      }
      observe = observe;
      unobserve = unobserve;
      disconnect = vi.fn();
    }
  );
  return {
    observe,
    unobserve,
    move: (target: Element, isIntersecting: boolean) => emit([{ target, isIntersecting }])
  };
}

it("keeps hidden sources unset, rechecks new URLs and does not reload when scrolling back", () => {
  const { move, unobserve } = viewport();
  const image = document.createElement("img");
  const action = nearImage(image, "/first");
  move(image, false);
  expect(image.hasAttribute("src")).toBe(false);
  move(image, true);
  expect(image.getAttribute("src")).toBe("/first");
  expect(unobserve).toHaveBeenCalledWith(image);
  move(image, false);
  expect(image.getAttribute("src")).toBe("/first");
  action.update("/second");
  expect(image.hasAttribute("src")).toBe(false);
  action.update("/third");
  move(image, true);
  expect(image.getAttribute("src")).toBe("/third");
  action.update("/gone");
  action.destroy();
  move(image, true);
  expect(image.hasAttribute("src")).toBe(false);
});

it("drops waiting work in a background tab and checks the viewport again on return", () => {
  const { move, observe } = viewport();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const queued = document.createElement("img");
  const notify = vi.fn();
  const stop = observeNearImage(queued, notify);
  move(queued, true);
  expect(notify).toHaveBeenLastCalledWith(true);
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(notify).toHaveBeenLastCalledWith(false);
  observe.mockClear();
  const hero = document.createElement("img");
  const action = nearImage(hero, "/hero");
  expect(observe).not.toHaveBeenCalled();
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(observe.mock.calls.map(([image]) => image)).toContain(hero);
  expect(hero.hasAttribute("src")).toBe(false);
  move(hero, true);
  expect(hero.getAttribute("src")).toBe("/hero");
  action.destroy();
  stop();
});

it("pauses covered images and rechecks them only after the last covering layer closes", async () => {
  const { move, observe } = viewport();
  const page = document.createElement("main");
  const panel = document.createElement("section");
  const queued = document.createElement("img");
  const hero = document.createElement("img");
  const top = document.createElement("img");
  page.append(panel);
  panel.append(queued, hero);
  document.body.append(page, top);
  const notify = vi.fn();
  const stop = observeNearImage(queued, notify);
  move(queued, true);
  page.setAttribute("inert", "");
  await Promise.resolve();
  expect(notify).toHaveBeenLastCalledWith(false);
  const art = nearImage(hero, "/covered");
  const cover = nearImage(top, "/top");
  move(hero, true);
  move(top, true);
  expect(hero.hasAttribute("src")).toBe(false);
  expect(top.getAttribute("src")).toBe("/top");
  observe.mockClear();
  panel.setAttribute("inert", "");
  page.removeAttribute("inert");
  await Promise.resolve();
  expect(observe).not.toHaveBeenCalled();
  panel.removeAttribute("inert");
  await Promise.resolve();
  expect(observe.mock.calls.map(([image]) => image)).toContain(hero);
  expect(hero.hasAttribute("src")).toBe(false);
  move(hero, true);
  move(queued, true);
  expect(hero.getAttribute("src")).toBe("/covered");
  expect(notify).toHaveBeenLastCalledWith(true);
  stop();
  art.destroy();
  cover.destroy();
  page.remove();
  top.remove();
});
