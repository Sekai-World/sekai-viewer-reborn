// Served with the English fallback by /push/worker.js. Never intercept page fetches.
/* global fallback */
/** @typedef {{kind:string, key:string, v:number, characterId:number|null,name:string|null,region:string|null,href:string}} Reminder */
const worker = /** @type {ServiceWorkerGlobalScope} */ (/** @type {unknown} */ (self));
const base = new URL("../", worker.registration.scope);
const regionPattern = /^(jp|en|tw|kr|cn)$/;
/** @param {Reminder} message @param {string} region @param {Record<string,string>} shows */
function destination(message, region, shows) {
  if (
    message.kind === "birthday" &&
    message.characterId !== null &&
    Number.isInteger(message.characterId) &&
    message.characterId >= 1 &&
    message.characterId <= 26
  ) {
    return `character/${regionPattern.test(region) ? region : "jp"}/${message.characterId}`;
  }
  const match = /^\/(event|card|live)\/(jp|en|tw|kr|cn)\/([1-9]\d*)$/.exec(message.href);
  if (!match) return null;
  const [, type, server, id] = match;
  if (type === "live") {
    const selected = shows[message.key.slice(5)];
    return `virtual-live/${regionPattern.test(selected) ? selected : server}/${id}`;
  }
  return `${type}/${server}/${id}`;
}
/** @param {Reminder} message */
async function notify(message) {
  if (
    message?.v !== 1 ||
    typeof message.key !== "string" ||
    !["eventStart", "eventEnd", "birthday", "oshiCard", "live"].includes(message.kind)
  )
    return;
  /** @type {{messages: Record<string,string>,region:string,shows:Record<string,string>} | undefined} */
  let stored;
  try {
    stored = await (
      await (
        await caches.open("classic-push")
      ).match(new URL("text.json", worker.registration.scope))
    )?.json();
  } catch {
    /* Use the bundled fallback. */
  }
  const href = destination(message, stored?.region ?? "jp", stored?.shows ?? {});
  if (!href) return;
  const t = (/** @type {string} */ key) => stored?.messages?.[key] || fallback[key];
  const character = t(`push.character.${message.characterId}`) || "—";
  const name = typeof message.name === "string" ? message.name.slice(0, 200) : "";
  /** @type {Record<string,string>} */
  const fields = {
    name: message.characterId ? character : name,
    card: name,
    server: typeof message.region === "string" ? message.region.toUpperCase() : ""
  };
  const format = (/** @type {string} */ part) =>
    t(`push.reminders.${message.kind}.${part}`).replace(
      /\{(name|card|server)\}/g,
      (_, key) => fields[key]
    );
  await worker.registration.showNotification(format("title"), {
    body: message.kind === "live" ? name || format("bodyUnnamed") : format("body"),
    tag: message.key,
    icon: new URL("images/icons/icon-192x192.png", base).href,
    data: { href }
  });
}
worker.addEventListener("install", (event) => event.waitUntil(worker.skipWaiting()));
worker.addEventListener("push", (event) => {
  let message;
  try {
    message = event.data?.json();
  } catch {
    return;
  }
  event.waitUntil(notify(message));
});
worker.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const href = event.notification.data?.href;
  if (
    typeof href !== "string" ||
    !/^(event|card|character|virtual-live)\/(jp|en|tw|kr|cn)\/[1-9]\d*$/.test(href)
  )
    return;
  event.waitUntil(worker.clients.openWindow(new URL(href, base).href));
});
