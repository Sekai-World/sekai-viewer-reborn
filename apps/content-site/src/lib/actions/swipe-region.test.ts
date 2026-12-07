import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { swipeRegion } from "./swipe-region";

const VIEWPORT = { width: 390, height: 844 };

let compactScreen = true;
let cleanupAction: (() => void) | undefined;

const setRect = (element: Element, rect: DOMRect): void => {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue(rect);
};

// A page root with a header that holds the region switcher; JP is active.
const renderPage = ({ switcherShown }: { switcherShown: boolean }) => {
  const section = document.createElement("section");
  section.innerHTML = `
    <div data-testid="header">
      <div data-region-switcher>
        <span data-region-option data-region-active="true">JP</span>
        <a data-region-option data-region-active="false" href="/cards/en">EN</a>
        <a data-region-option data-region-active="false" href="/cards/tw">TW</a>
      </div>
    </div>
    <div data-testid="content"></div>`;
  document.body.append(section);
  setRect(section, new DOMRect(0, 0, VIEWPORT.width, 2000));
  setRect(section.querySelector('[data-testid="header"]')!, new DOMRect(0, 70, 390, 44));
  setRect(section.querySelector('[data-testid="content"]')!, new DOMRect(0, 120, 390, 1800));
  const switcher = section.querySelector<HTMLElement>("[data-region-switcher]")!;
  setRect(switcher, switcherShown ? new DOMRect(200, 70, 150, 44) : new DOMRect());
  const options = [...switcher.querySelectorAll<HTMLElement>("[data-region-option]")];
  options.forEach((option, index) =>
    setRect(option, switcherShown ? new DOMRect(200 + index * 48, 70, 44, 44) : new DOMRect())
  );
  if (!switcherShown) switcher.style.display = "none";
  const clicks = options.map((option) => vi.spyOn(option, "click").mockImplementation(() => {}));

  const action = swipeRegion(section);
  cleanupAction = () => action?.destroy?.();
  return { section, header: section.querySelector<HTMLElement>('[data-testid="header"]')!, clicks };
};

const touch = (target: Element, type: string, x: number, y: number): void => {
  const point = { identifier: 1, clientX: x, clientY: y };
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    touches: { value: type === "touchend" ? [] : [point] },
    changedTouches: { value: [point] }
  });
  target.dispatchEvent(event);
};

const swipeLeft = async (target: Element): Promise<void> => {
  touch(target, "touchstart", 300, 400);
  touch(target, "touchmove", 200, 402);
  touch(target, "touchend", 150, 404);
  await vi.runAllTimersAsync();
};

beforeEach(() => {
  vi.useFakeTimers();
  compactScreen = true;
  vi.stubGlobal("innerWidth", VIEWPORT.width);
  vi.stubGlobal("innerHeight", VIEWPORT.height);
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(max-width: 47.99rem)" ? compactScreen : true,
    media: query
  }));
});

afterEach(() => {
  cleanupAction?.();
  cleanupAction = undefined;
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("swipeRegion", () => {
  it("moves to the next region of a visible switcher", async () => {
    compactScreen = false;
    const { section, clicks } = renderPage({ switcherShown: true });

    await swipeLeft(section.querySelector('[data-testid="content"]')!);

    expect(clicks[1]).toHaveBeenCalledTimes(1);
    expect(clicks[2]).not.toHaveBeenCalled();
  });

  it("keeps working on a phone, where the switcher is hidden, while the header is on screen", async () => {
    const { section, clicks } = renderPage({ switcherShown: false });

    await swipeLeft(section.querySelector('[data-testid="content"]')!);

    expect(clicks[1]).toHaveBeenCalledTimes(1);
  });

  it("does nothing on a phone once the header has scrolled away, as with a shown switcher", async () => {
    const { section, header, clicks } = renderPage({ switcherShown: false });
    setRect(header, new DOMRect(0, -200, 390, 44));

    await swipeLeft(section.querySelector('[data-testid="content"]')!);

    for (const click of clicks) expect(click).not.toHaveBeenCalled();
  });

  it("ignores a hidden switcher on a wider screen", async () => {
    compactScreen = false;
    const { section, clicks } = renderPage({ switcherShown: false });

    await swipeLeft(section.querySelector('[data-testid="content"]')!);

    for (const click of clicks) expect(click).not.toHaveBeenCalled();
  });
});
