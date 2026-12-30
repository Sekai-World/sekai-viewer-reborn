import source from "../../../../push/worker.js?raw";
import english from "#classic/i18n/en/common.json";
import type { RequestHandler } from "./$types";

const fallback = Object.fromEntries(
  Object.entries(english).filter(
    ([k]) => k.startsWith("push.reminders.") || k.startsWith("push.character.")
  )
);
export const GET: RequestHandler = () =>
  new Response(`const fallback=${JSON.stringify(fallback)};\n${source}`, {
    headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" }
  });
