import { createHash } from "node:crypto";
import { buildPictureUrl, getPictureLayout, type PictureSpec } from "../picture-url";
import { renderPicture, type RemoteLayerFetcher } from "./render";

export {
  PictureSourceMissingError,
  renderPicture,
  type RemoteLayerFetcher,
  type RenderedLayout,
  type RenderPictureOptions
} from "./render";
export {
  DEFAULT_LAYER_MAX_BYTES,
  DEFAULT_LAYER_TIMEOUT_MS,
  PictureSourceError,
  createHttpLayerFetcher,
  type HttpLayerFetcherOptions
} from "./http-layer-fetcher";

export type RenderedPicture = Readonly<{
  body: Uint8Array<ArrayBuffer>;
  /** A strong ETag of the bytes, quotes included. */
  etag: string;
  contentType: "image/webp";
  /**
   * False when an optional layer (an honor's medal or Live MASTER scroll) was missing and left
   * out: the picture is right for now, but may change once the layer appears.
   */
  complete: boolean;
}>;

/** New renders one renderer runs at once unless `maxConcurrentRenders` says otherwise. */
export const DEFAULT_MAX_CONCURRENT_RENDERS = 4;

/** Renders one renderer keeps waiting for a free place unless `maxQueuedRenders` says otherwise. */
export const DEFAULT_MAX_QUEUED_RENDERS = 64;

/** Milliseconds a request may take, waiting and rendering, unless `renderTimeoutMs` says otherwise. */
export const DEFAULT_RENDER_TIMEOUT_MS = 10_000;

/**
 * The renderer runs and holds as many renders as it may, or the request waited for a free place
 * past its deadline; the request may be retried later.
 */
export class PictureRendererBusyError extends Error {
  public constructor() {
    super("Too many pictures are being rendered.");
    this.name = "PictureRendererBusyError";
  }
}

/** A started render ran past the request's deadline; it was given up. */
export class PictureRenderTimeoutError extends Error {
  public constructor(timeoutMs: number) {
    super(`The picture was not rendered within ${timeoutMs} ms.`);
    this.name = "PictureRenderTimeoutError";
  }
}

const createEtag = (body: Uint8Array): string =>
  `"${createHash("sha256").update(body).digest("base64url")}"`;

/**
 * Renders pictures. Concurrent requests for the same picture share one render; nothing is kept
 * once it has been answered, so caching is left to HTTP (the browser and the edge). At most
 * `maxConcurrentRenders` different pictures render at once. Up to `maxQueuedRenders` more wait
 * for a free place, first come first served (a page of thumbnails asks for dozens at once);
 * beyond that a request rejects with `PictureRendererBusyError`, so waiting work stays bounded.
 *
 * Each request has `renderTimeoutMs` from its arrival, waiting included. Still waiting then, it
 * leaves the queue and rejects with `PictureRendererBusyError`. Still rendering, it rejects with
 * `PictureRenderTimeoutError` and its remote reads are aborted; the decoding already under way
 * cannot be stopped, so the render keeps its place until it settles, and only then lets the
 * next one start.
 */
export const createPictureRenderer = ({
  fetchRemoteLayer,
  maxConcurrentRenders = DEFAULT_MAX_CONCURRENT_RENDERS,
  maxQueuedRenders = DEFAULT_MAX_QUEUED_RENDERS,
  renderTimeoutMs = DEFAULT_RENDER_TIMEOUT_MS
}: {
  fetchRemoteLayer: RemoteLayerFetcher;
  maxConcurrentRenders?: number;
  maxQueuedRenders?: number;
  renderTimeoutMs?: number;
}): { render: (spec: PictureSpec) => Promise<RenderedPicture> } => {
  /** Running and waiting renders, by picture. */
  const inFlight = new Map<string, Promise<RenderedPicture>>();
  /** Each entry starts one waiting render. */
  const waiting: (() => void)[] = [];
  let running = 0;

  /** Frees a place once a started render settles: handed to the next waiting render, if any. */
  const release = (): void => {
    const next = waiting.shift();
    if (next === undefined) running -= 1;
    else next();
  };

  const renderNew = (spec: PictureSpec): Promise<RenderedPicture> =>
    new Promise<RenderedPicture>((resolve, reject) => {
      const controller = new AbortController();
      /** Set while the render waits for a place. */
      let start: (() => void) | null = null;
      const deadline = setTimeout(() => {
        if (start !== null) {
          waiting.splice(waiting.indexOf(start), 1);
          reject(new PictureRendererBusyError());
        } else {
          controller.abort();
          reject(new PictureRenderTimeoutError(renderTimeoutMs));
        }
      }, renderTimeoutMs);
      const run = (): void => {
        start = null;
        renderPicture(getPictureLayout(spec), fetchRemoteLayer, { signal: controller.signal })
          .then(
            ({ body, complete }) =>
              resolve({ body, etag: createEtag(body), contentType: "image/webp", complete }),
            reject
          )
          .catch(reject)
          .finally(() => {
            clearTimeout(deadline);
            release();
          });
      };
      if (running < maxConcurrentRenders) {
        running += 1;
        run();
      } else {
        // The place is handed over by the render that frees it, so `running` stays as it is.
        start = run;
        waiting.push(run);
      }
    });

  return {
    render: (spec) => {
      const key = buildPictureUrl(spec, "");
      const pending = inFlight.get(key);
      if (pending !== undefined) return pending;
      if (running >= maxConcurrentRenders && waiting.length >= maxQueuedRenders) {
        return Promise.reject(new PictureRendererBusyError());
      }
      const rendering = renderNew(spec).finally(() => inFlight.delete(key));
      inFlight.set(key, rendering);
      return rendering;
    }
  };
};
