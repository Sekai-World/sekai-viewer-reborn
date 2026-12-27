import { readFileSync } from "node:fs";

type FirstPaintOptions = Readonly<{
  now?: number;
  matchMedia?: (query: string) => boolean;
}>;

const template = new DOMParser().parseFromString(readFileSync("src/app.html", "utf8"), "text/html");
// The other inline head scripts have IDs and handle routing, login and stale builds.
const scripts = template.head.querySelectorAll("script:not([id]):not([src])");
if (scripts.length !== 1) throw new Error("Expected one inline preference bootstrap in app.html");
const execute = new Function("document", "localStorage", "window", "Date", scripts[0].textContent);

/** Execute the inline first-paint bootstrap against an isolated document and storage. */
export const runFirstPaint = (
  document: Document,
  storage: Pick<Storage, "getItem">,
  options: FirstPaintOptions = {}
): void => {
  const now = options.now ?? Date.now();
  const FixedDate = class extends Date {
    static override now(): number {
      return now;
    }
  };
  const runtimeWindow = {
    matchMedia: (query: string): { matches: boolean } => ({
      matches: options.matchMedia?.(query) ?? false
    })
  };
  execute(document, storage, runtimeWindow, FixedDate);
};
