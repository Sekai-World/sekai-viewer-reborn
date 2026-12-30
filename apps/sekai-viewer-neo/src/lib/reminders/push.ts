export * from "@platform/sekai-domain/push/subscription";
import { PUSH_TEXT_CACHE, PUSH_TEXT_URL, pushTextKeys } from "./push-message.js";

/** The service worker the push messages arrive at (`src/service-worker.ts`). */
export const SERVICE_WORKER_URL = "/service-worker.js";

/** Keeps the notification strings, in the visitor's language, where the service worker reads them. */
export const storePushText = async (
  translate: (key: string) => string,
  storage: CacheStorage = caches
): Promise<void> => {
  // A key the language lacks comes back as the key itself: the service worker uses English then.
  const messages = Object.fromEntries(
    pushTextKeys.flatMap((key) => {
      const value = translate(key);
      return value === key ? [] : [[key, value]];
    })
  );
  const cache = await storage.open(PUSH_TEXT_CACHE);
  await cache.put(
    PUSH_TEXT_URL,
    new Response(JSON.stringify(messages), { headers: { "content-type": "application/json" } })
  );
};
