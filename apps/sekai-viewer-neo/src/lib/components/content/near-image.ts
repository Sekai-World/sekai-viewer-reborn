// Native lazy loading may start several screens away. Keep src out of the initial HTML and
// share one observer across artwork, icons and thumbnails waiting for a queue slot.
type Notify = (near: boolean) => void;
const pending = new Map<Element, Notify>();
let observer: IntersectionObserver | undefined;

function visibilityChanged() {
  if (document.hidden) {
    observer?.disconnect();
    for (const notify of pending.values()) notify(false);
  } else {
    // Positions may have changed while the tab was in the background.
    for (const image of pending.keys()) observer?.observe(image);
  }
}

export function observeNearImage(image: HTMLImageElement, notify: Notify): () => void {
  if (typeof IntersectionObserver === "undefined") {
    notify(true);
    return () => {};
  }
  if (!observer) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          pending.get(entry.target)?.(entry.isIntersecting && !document.hidden);
        }
      },
      { rootMargin: "120px 0px" }
    );
    document.addEventListener("visibilitychange", visibilityChanged);
  }
  pending.set(image, notify);
  if (!document.hidden) observer.observe(image);
  return () => {
    if (pending.get(image) !== notify) return;
    pending.delete(image);
    observer?.unobserve(image);
    if (!pending.size) {
      document.removeEventListener("visibilitychange", visibilityChanged);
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
  }
  update(src);
  return { update, destroy: () => stop?.() };
}
