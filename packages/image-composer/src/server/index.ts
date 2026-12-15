import { createHash } from "node:crypto";
import { buildPictureUrl, getPictureLayout, type PictureSpec } from "../picture-url";
import { renderPicture, type RemoteLayerFetcher } from "./render";

export { PictureSourceMissingError, renderPicture, type RemoteLayerFetcher } from "./render";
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
}>;

const createEtag = (body: Uint8Array): string =>
  `"${createHash("sha256").update(body).digest("base64url")}"`;

/**
 * Renders pictures. Concurrent requests for the same picture share one render; nothing is kept
 * once it has been answered, so caching is left to HTTP (the browser and the edge).
 */
export const createPictureRenderer = ({
  fetchRemoteLayer
}: {
  fetchRemoteLayer: RemoteLayerFetcher;
}): { render: (spec: PictureSpec) => Promise<RenderedPicture> } => {
  const inFlight = new Map<string, Promise<RenderedPicture>>();

  const renderNew = async (spec: PictureSpec): Promise<RenderedPicture> => {
    const body = await renderPicture(getPictureLayout(spec), fetchRemoteLayer);
    return { body, etag: createEtag(body), contentType: "image/webp" };
  };

  return {
    render: (spec) => {
      const key = buildPictureUrl(spec, "");
      const pending = inFlight.get(key);
      if (pending !== undefined) return pending;
      const rendering = renderNew(spec).finally(() => inFlight.delete(key));
      inFlight.set(key, rendering);
      return rendering;
    }
  };
};
