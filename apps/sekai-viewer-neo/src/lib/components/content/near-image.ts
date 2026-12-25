// Native lazy loading may start several screens away. Keep src out of the initial HTML and
// share one observer across artwork, icons and thumbnails waiting for a queue slot.
type Notify = (near: boolean) => void;
const pending = new Map<Element, Notify>();
let observer: IntersectionObserver | undefined;
let layers: MutationObserver | undefined;

const covered = (image: Element) => document.hidden || image.closest("[inert]") !== null;

function checkVisibility(image: Element, notify: Notify) {
  if (covered(image)) {
    observer?.unobserve(image);
    notify(false);
  } else if (observer) {
    // Re-observing an uncovered image gets a fresh position before it can rejoin the queue.
    observer.observe(image);
  } else notify(true);
}

function visibilityChanged() {
  for (const [image, notify] of pending) checkVisibility(image, notify);
}

export function observeNearImage(image: HTMLImageElement, notify: Notify): () => void {
  if (!pending.size) {
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            pending.get(entry.target)?.(entry.isIntersecting && !covered(entry.target));
          }
        },
        { rootMargin: "120px 0px" }
      );
    }
    // Opening a layer makes its background inert without changing its intersection rectangle.
    layers = new MutationObserver(visibilityChanged);
    layers.observe(document.documentElement, { subtree: true, attributeFilter: ["inert"] });
    document.addEventListener("visibilitychange", visibilityChanged);
  }
  pending.set(image, notify);
  checkVisibility(image, notify);
  return () => {
    if (pending.get(image) !== notify) return;
    pending.delete(image);
    observer?.unobserve(image);
    if (!pending.size) {
      document.removeEventListener("visibilitychange", visibilityChanged);
      layers?.disconnect();
      layers = undefined;
      observer?.disconnect();
      observer = undefined;
    }
  };
}

/** Ordinary images load once per URL. A replacement must qualify again in its own position. */
export function nearImage(image: HTMLImageElement, src: string | null | undefined) {
  let stop: (() => void) | undefined;
  function update(url: string | null | undefined) {
    stop?.();
    image.removeAttribute("src");
    if (!url) return;
    stop = observeNearImage(image, (near) => {
      if (!near) return;
      stop?.();
      image.src = url;
    });
    // Without IntersectionObserver the callback can run before observeNearImage returns.
    if (image.hasAttribute("src")) stop();
  }
  update(src);
  return { update, destroy: () => stop?.() };
}
