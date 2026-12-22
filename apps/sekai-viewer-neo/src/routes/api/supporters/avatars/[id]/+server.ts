import { sekaiApiBase } from "#lib/server/sekai-api.js";
import { AVATAR_ID } from "#lib/supporters.js";
import type { RequestHandler } from "./$types";

const TIMEOUT_MS = 5_000;
const TYPES: readonly (string | null)[] = ["image/jpeg", "image/png", "image/webp"];

/** A supporter's picture, which sekai-api keeps; its id names its bytes. */
export const GET: RequestHandler = async ({ fetch, params: { id } }) => {
  const base = sekaiApiBase();
  if (!base || !AVATAR_ID.test(id)) return new Response(null, { status: 404 });
  try {
    const picture = await fetch(`${base}/supporters/avatars/${id}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
    if (picture.status === 404) return new Response(null, { status: 404 });
    const type = picture.headers.get("content-type");
    if (!picture.ok || type === null || !TYPES.includes(type)) {
      return new Response(null, { status: 502 });
    }
    return new Response(await picture.arrayBuffer(), {
      headers: {
        "content-type": type,
        "x-content-type-options": "nosniff",
        "cache-control": "public, max-age=86400"
      }
    });
  } catch {
    return new Response(null, { status: 502 });
  }
};
