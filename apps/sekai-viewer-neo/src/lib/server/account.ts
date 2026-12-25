// The account sync's server side (DESIGN.md › Account): Neo forwards the browser's request, with
// its Keycloak access token, to sekai-api's `/me/data`, which checks the token and keeps the
// document. sekai-api stays inside the cluster; nothing here is cached or logged.
import { json } from "@sveltejs/kit";
import { bearerOf, emptyAnswer, noStore } from "@platform/sekai-domain/account/proxy";
import { payloadOf, sekaiApiBase } from "./sekai-api.js";
export { bearerOf, emptyAnswer, noStore };

/** sekai-api's limit for the account document. */
export const MAX_ACCOUNT_BODY_BYTES = 1024 * 1024;

/** Forwards a request for the visitor's account data; answers sekai-api's payload. */
export const forwardAccountData = async (
  fetch: typeof globalThis.fetch,
  method: "GET" | "PUT" | "DELETE",
  request: Request
): Promise<Response> => {
  const base = sekaiApiBase();
  if (!base) return emptyAnswer(503);
  const authorization = bearerOf(request);
  if (authorization === null) return emptyAnswer(401);
  let body: string | undefined;
  if (method === "PUT") {
    if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) {
      return emptyAnswer(415);
    }
    body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_ACCOUNT_BODY_BYTES) return emptyAnswer(413);
  }
  let response: Response;
  try {
    response = await fetch(`${base}/me/data`, {
      method,
      headers: {
        authorization,
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" })
      },
      body
    });
  } catch {
    return emptyAnswer(502);
  }
  if (response.status === 204) return emptyAnswer(204);
  if (response.status === 200 || response.status === 409) {
    try {
      return json(payloadOf(await response.json()), {
        status: response.status,
        headers: noStore
      });
    } catch {
      return emptyAnswer(502);
    }
  }
  // The visitor's request or token was refused, or sync is off at sekai-api: say so.
  return emptyAnswer([400, 401, 413, 503].includes(response.status) ? response.status : 502);
};
