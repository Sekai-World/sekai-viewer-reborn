// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function setup() {
  const { watchThumbnail } = await import("./thumbnail-queue.js");
  return (id: number) => {
    const image = document.createElement("img");
    const decoded = Promise.withResolvers<void>();
    image.decode = () => decoded.promise;
    const ready = vi.fn();
    const error = vi.fn();
    const cancel = watchThumbnail(image, `/image-${id}`, ready, error);
    return { image, decoded, ready, error, cancel };
  };
}

it("paces starts, caps outstanding decodes and drops cancelled work", async () => {
  const watch = await setup();
  const a = watch(1);
  const b = watch(2);
  const c = watch(3);
  const rest = Array.from({ length: 17 }, (_, i) => watch(i + 4));
  const e = watch(21);
  const f = watch(22);
  await vi.advanceTimersByTimeAsync(49);
  expect(a.image.src).toContain("image-1");
  expect(b.image.src).toBe("");
  await vi.advanceTimersByTimeAsync(1000);
  expect(rest.every((job) => job.image.src !== "")).toBe(true);
  expect(e.image.src).toBe("");
  expect(a.ready).not.toHaveBeenCalled();
  e.cancel();
  a.cancel();
  a.decoded.resolve();
  b.decoded.resolve();
  await vi.advanceTimersByTimeAsync(1);
  expect(a.ready).not.toHaveBeenCalled();
  expect(b.ready).toHaveBeenCalledOnce();
  expect(e.image.src).toBe("");
  expect(f.image.src).toContain("image-22");
  await vi.advanceTimersByTimeAsync(20_000);
  expect(c.error).toHaveBeenCalledOnce();
  c.decoded.resolve();
  await Promise.resolve();
  expect(c.ready).not.toHaveBeenCalled();
});

it("keeps fast responses within 20 starts in every rolling second", async () => {
  const watch = await setup();
  const starts: number[] = [];
  for (let i = 0; i < 50; i++) {
    const job = watch(i);
    job.image.decode = async () => {
      starts.push(performance.now());
    };
  }
  await vi.advanceTimersByTimeAsync(2500);
  expect(starts).toHaveLength(50);
  for (const start of starts) {
    expect(starts.filter((t) => t >= start && t < start + 1000).length).toBeLessThanOrEqual(20);
  }
});

it("ignores hidden, scrolled-away and disconnected images", async () => {
  let visible: (value: boolean) => void;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(notify: (entries: { target: Element; isIntersecting: boolean }[]) => void) {
        visible = (value) => notify([{ target: job.image, isIntersecting: value }]);
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  );
  const watch = await setup();
  const job = watch(1);
  await vi.advanceTimersByTimeAsync(500);
  expect(job.image.src).toBe("");
  visible!(true);
  visible!(false);
  await vi.advanceTimersByTimeAsync(500);
  expect(job.image.src).toBe("");
  job.cancel();
  visible!(true);
  await vi.advanceTimersByTimeAsync(500);
  expect(job.image.src).toBe("");
});

it("keeps a queued thumbnail off a covered page until the page becomes active again", async () => {
  const watch = await setup();
  const page = document.createElement("main");
  document.body.append(page);
  const first = watch(1);
  const second = watch(2);
  page.append(first.image, second.image);
  await vi.advanceTimersByTimeAsync(10);
  expect(first.image.src).toContain("image-1");
  page.setAttribute("inert", "");
  await vi.advanceTimersByTimeAsync(200);
  expect(second.image.src).toBe("");
  expect(first.image.src).toContain("image-1");
  page.removeAttribute("inert");
  await vi.advanceTimersByTimeAsync(10);
  expect(second.image.src).toContain("image-2");
  first.cancel();
  second.cancel();
  page.remove();
});

it("stops the next scheduled start on an observable 429 without retrying the failed URL", async () => {
  vi.stubGlobal(
    "PerformanceObserver",
    class {
      static supportedEntryTypes = ["resource"];
      observe = vi.fn();
      disconnect = vi.fn();
      takeRecords = () => [{ name: a.image.src, responseStatus: 429 }];
    }
  );
  const watch = await setup();
  const a = watch(1);
  const b = watch(2);
  await vi.advanceTimersByTimeAsync(10);
  a.decoded.reject(new Error("rate limited"));
  await vi.advanceTimersByTimeAsync(2999);
  expect(a.error).toHaveBeenCalledOnce();
  expect(b.image.src).toBe("");
  await vi.advanceTimersByTimeAsync(2);
  expect(b.image.src).toContain("image-2");
  expect(a.image.src).toBe("");
  b.cancel();
});
