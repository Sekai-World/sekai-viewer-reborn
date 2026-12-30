import { forwardSubscription } from "#classic/server/push.js";
import type { RequestHandler } from "./$types";

const answer = (status: number): Response =>
  new Response(null, { status, headers: { "cache-control": "private, no-store" } });

const change: RequestHandler = async ({ fetch, request, url }) => {
  if (request.headers.get("origin") !== url.origin) return answer(403);
  return answer(
    (await forwardSubscription(fetch, request.method === "PUT" ? "PUT" : "DELETE", request)).status
  );
};
export const PUT = change;
export const DELETE = change;
