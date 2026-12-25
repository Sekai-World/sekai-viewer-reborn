import { observeNearImage } from "./near-image.js";

// Bound both slow requests and bursts, sharing one budget across the page and its open layers.
const MAX_ACTIVE = 20;
const START_INTERVAL = 1000 / 20;
const TIMEOUT = 20_000;
const COOLDOWN = 3_000;
const waiting = new Set<() => void>();
let active = 0;
let nextStart = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function pump(): void {
  if (!waiting.size || active >= MAX_ACTIVE || timer !== undefined) return;
  const delay = Math.max(0, Math.ceil(nextStart - performance.now()));
  timer = setTimeout(() => {
    timer = undefined;
    if (performance.now() < nextStart) return pump();
    const start = waiting.values().next().value;
    if (!start) return;
    waiting.delete(start);
    active++;
    start();
    nextStart = performance.now() + START_INTERVAL;
    pump();
  }, delay);
}

/** Assign src only near the viewport. Keep native image caching and cross-origin loading. */
export function watchThumbnail(
  image: HTMLImageElement,
  src: string,
  onReady: () => void,
  onError: () => void
): () => void {
  let state: "waiting" | "running" | "done" = "waiting";
  let timing: PerformanceObserver | undefined;
  let limited = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  // Observe only while downloading: the document's resource buffer can already be full.
  // Cross-origin responses can hide the status, so pacing never depends on observing a 429.
  function checkStatus(entries: PerformanceEntry[]): void {
    limited ||= entries.some(
      (entry) =>
        entry.name === image.src && (entry as PerformanceResourceTiming).responseStatus === 429
    );
  }

  function finish(result: "ready" | "error" | "cancel"): void {
    if (state !== "running") return;
    state = "done";
    clearTimeout(timeout);
    active--;
    if (timing) {
      checkStatus(timing.takeRecords());
      timing.disconnect();
    }
    if (limited) {
      nextStart = performance.now() + COOLDOWN;
      clearTimeout(timer);
      timer = undefined;
    }
    if (result !== "ready") image.removeAttribute("src");
    pump();
    if (result === "ready") onReady();
    if (result === "error") onError();
  }

  function start(): void {
    stopObserving();
    state = "running";
    if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes("resource")) {
      timing = new PerformanceObserver((list) => checkStatus(list.getEntries()));
      timing.observe({ type: "resource" });
    }
    timeout = setTimeout(() => finish("error"), TIMEOUT);
    image.src = src;
    void image.decode().then(
      () => finish("ready"),
      () => finish("error")
    );
  }

  const stopObserving = observeNearImage(image, (near) => {
    if (state !== "waiting") return;
    if (near) {
      waiting.add(start);
      pump();
    } else waiting.delete(start);
  });

  return () => {
    stopObserving();
    waiting.delete(start);
    finish("cancel");
    state = "done";
  };
}
