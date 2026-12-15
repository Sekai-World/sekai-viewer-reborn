import { COMPOSED_IMAGE_ALLOWED_REFERERS } from "$app/env/private";
import {
  isRefererAllowed,
  parsePictureUrl,
  parseRefererAllowlist,
  type PictureSpec
} from "@platform/image-composer";
import {
  createHttpLayerFetcher,
  createPictureRenderer,
  PictureSourceMissingError,
  type RenderedPicture
} from "@platform/image-composer/server";
import { getRemoteAssetEndpointURL } from "#lib/assets/index.js";
import { COMPOSED_IMAGE_BASE } from "#lib/composed-image.js";
import { getInternalRemoteAssetBaseUrl } from "#lib/server/config.js";
import { NO_STORE_CONTROL } from "#lib/server/page-cache.js";

/**
 * The `/img` endpoint: composed pictures (see `@platform/image-composer`) whose URL names every
 * input, so it never calls master-api. Art is read the way other server-side asset fetches are:
 * from `SEKAI_REMOTE_ASSET_BASE_URL`, else from `PUBLIC_REMOTE_ASSET_BASE_URL`; server-side
 * fetches need an absolute URL, so a path-only base answers 502.
 */

export type ComposedImageRenderer = { render: (spec: PictureSpec) => Promise<RenderedPicture> };

const defaultRenderer: ComposedImageRenderer = createPictureRenderer({
  fetchRemoteLayer: createHttpLayerFetcher({
    resolveUrl: (key, region) =>
      getRemoteAssetEndpointURL(key, region, getInternalRemoteAssetBaseUrl())
  })
});

const plainAnswer = (status: number, text: string): Response =>
  new Response(text, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": NO_STORE_CONTROL }
  });

const ANSWER_TEXT: Readonly<Record<400 | 403 | 404 | 502, string>> = {
  400: "Bad request",
  403: "Forbidden",
  404: "Not found",
  502: "Bad gateway"
};

/** True when `If-None-Match` names `etag` (weak comparison, as RFC 9110 requires) or is `*`. */
const matchesEtag = (ifNoneMatch: string | null, etag: string): boolean => {
  if (ifNoneMatch === null) return false;
  const opaque = (tag: string) => tag.trim().replace(/^W\//, "");
  return ifNoneMatch.split(",").some((tag) => tag.trim() === "*" || opaque(tag) === opaque(etag));
};

export type ComposedImageRequest = {
  request: Request;
  url: URL;
  /** The 200 and 304 cache headers (`getImageCacheHeaders`). */
  cacheHeaders: Readonly<Record<string, string>>;
};

/**
 * Answers a GET (or HEAD) of `/img/…`: 403 for a refused `Referer`, 400 for a malformed URL,
 * 404 for an unknown picture, another composition version or art missing from every bucket,
 * 502 when the art cannot be read or decoded; all of them `private, no-store`. A picture is
 * `image/webp` with a strong `ETag` and `cacheHeaders`, or a 304 for a matching
 * `If-None-Match`.
 */
export const createComposedImageHandler = ({
  renderer = defaultRenderer,
  allowedReferers = COMPOSED_IMAGE_ALLOWED_REFERERS
}: { renderer?: ComposedImageRenderer; allowedReferers?: string } = {}) => {
  const allowlist = parseRefererAllowlist(allowedReferers);
  const prefix = `${COMPOSED_IMAGE_BASE}/`;

  return async ({ request, url, cacheHeaders }: ComposedImageRequest): Promise<Response> => {
    if (!isRefererAllowed(request.headers.get("referer"), allowlist)) {
      return plainAnswer(403, ANSWER_TEXT[403]);
    }
    const parsed = url.pathname.startsWith(prefix)
      ? parsePictureUrl(url.pathname.slice(prefix.length), url.search)
      : ({ ok: false, status: 404 } as const);
    if (!parsed.ok) return plainAnswer(parsed.status, ANSWER_TEXT[parsed.status]);

    let picture: RenderedPicture;
    try {
      picture = await renderer.render(parsed.spec);
    } catch (error) {
      if (error instanceof PictureSourceMissingError) return plainAnswer(404, ANSWER_TEXT[404]);
      console.error("Composing an image failed.", error);
      return plainAnswer(502, ANSWER_TEXT[502]);
    }

    const headers = { etag: picture.etag, ...cacheHeaders };
    if (matchesEtag(request.headers.get("if-none-match"), picture.etag)) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(picture.body, {
      headers: {
        ...headers,
        "content-type": picture.contentType,
        "content-length": String(picture.body.byteLength)
      }
    });
  };
};

export const answerComposedImage = createComposedImageHandler();
