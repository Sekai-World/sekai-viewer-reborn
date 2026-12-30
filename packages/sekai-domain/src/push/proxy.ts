import { payloadOf } from "../account/proxy.js";
/** The largest subscription body passed on; a real one is well under 4 KB. */
const MAX_BODY_BYTES = 16 * 1024;

export type PushAnswer = { readonly status: number; readonly body?: unknown };

export function pushProxy(sekaiApiBase: () => string | null, readKey: () => string | undefined) {
  const configured = (): { base: string; key: string } | null => {
    const base = sekaiApiBase();
    const key = (readKey() ?? "").trim();
    return base && key ? { base, key } : null;
  };

  /** sekai-api's public VAPID key, which the browser subscribes with. */
  const pushKey = async (fetch: typeof globalThis.fetch): Promise<PushAnswer> => {
    const base = sekaiApiBase();
    if (!base || !configured()) return { status: 503 };
    try {
      const response = await fetch(`${base}/push/key`, { headers: { accept: "application/json" } });
      if (!response.ok) return { status: 502 };
      const data = payloadOf(await response.json()) as { publicKey?: unknown } | null;
      return typeof data?.publicKey === "string" && data.publicKey !== ""
        ? { status: 200, body: { publicKey: data.publicKey } }
        : { status: 502 };
    } catch {
      return { status: 502 };
    }
  };

  /** Saves (PUT) or removes (DELETE) a browser's subscription at sekai-api, which checks it. */
  const forwardSubscription = async (
    fetch: typeof globalThis.fetch,
    method: "PUT" | "DELETE",
    request: Request
  ): Promise<PushAnswer> => {
    const target = configured();
    if (!target) return { status: 503 };
    if (!(request.headers.get("content-type") ?? "").startsWith("application/json")) {
      return { status: 415 };
    }
    const body = await request.text();
    if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) return { status: 413 };
    try {
      const response = await fetch(`${target.base}/push/subscriptions`, {
        method,
        headers: { "content-type": "application/json", "x-push-key": target.key },
        body
      });
      if (response.ok) return { status: 204 };
      // The browser's request was wrong (a bad field): say so; anything else is sekai-api's.
      return { status: response.status === 400 || response.status === 404 ? response.status : 502 };
    } catch {
      return { status: 502 };
    }
  };

  return { pushKey, forwardSubscription, enabled: () => configured() !== null };
}
