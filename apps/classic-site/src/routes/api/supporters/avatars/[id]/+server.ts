import { AVATAR_ID } from "@platform/sekai-domain/account/supporters";
import { emptyAnswer } from "@platform/sekai-domain/account/proxy";
import { supporterBase } from "#classic/server/supporter.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ fetch, params: { id } }) => {
  const base = supporterBase();
  if (!base || !AVATAR_ID.test(id)) return emptyAnswer(404);
  try {
    const image = await fetch(`${base}/supporters/avatars/${id}`, {
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(5000)
    });
    const type = image.headers.get("content-type");
    if (image.status === 404) return emptyAnswer(404);
    if (!image.ok || !type || !["image/png", "image/jpeg", "image/webp"].includes(type))
      return emptyAnswer(502);
    return new Response(image.body, {
      headers: {
        "content-type": type,
        "x-content-type-options": "nosniff",
        "cache-control": "public, max-age=86400"
      }
    });
  } catch {
    return emptyAnswer(502);
  }
};
