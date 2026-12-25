import { SEKAI_API_BASE_URL } from "$app/env/private";
import {
  apiBase,
  emptyAnswer,
  payloadOf,
  supporterProxy
} from "@platform/sekai-domain/account/proxy";
import { pollsOf } from "@platform/sekai-domain/account/polls";
import { supporterListOf } from "@platform/sekai-domain/account/supporters";

export const supporterBase = () => apiBase(SEKAI_API_BASE_URL);
const forward = supporterProxy(supporterBase);

// Only the visitor's supporter operations. Never proxy arbitrary /me, sync or admin URLs.
const operations: Record<string, RegExp> = {
  GET: /^(entitlements|links|tickets|votes)$/,
  POST: /^(links\/(patreon|kofi|afdian)(\/start)?|tickets\/(redeem|[\da-f-]{36}\/(use|code)))$/,
  PUT: /^(supporter-list|votes\/[\da-f-]{36})$/,
  DELETE: /^links\/(patreon|kofi|afdian)$/
};

export const accountResponse = (fetcher: typeof fetch, request: Request, path: string) =>
  operations[request.method]?.test(path) ? forward(fetcher, request, path) : emptyAnswer(404);

export const publicSupport = async (fetcher: typeof fetch, path: "polls" | "supporters") => {
  const base = supporterBase();
  if (!base) return emptyAnswer(503);
  try {
    const response = await fetcher(`${base}/${path}`, {
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return emptyAnswer(503);
    const data = payloadOf(await response.json());
    const result = path === "polls" ? pollsOf(data) : supporterListOf(data);
    if (!result) return emptyAnswer(502);
    return Response.json(path === "polls" ? { polls: result } : result, {
      headers: { "cache-control": path === "polls" ? "public, max-age=0" : "public, max-age=300" }
    });
  } catch {
    return emptyAnswer(503);
  }
};
