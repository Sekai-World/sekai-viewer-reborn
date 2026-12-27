import { isStoryKind, type StoryKind } from "@platform/sekai-domain";
import { contentLayerFor, type LayerId } from "#lib/layers/layers.js";
import type { Tab } from "#lib/views/library/library-memory.js";

type Destination = Exclude<Tab, "all"> | "characters";

const details: Partial<Record<LayerId, Destination>> = {
  card: "cards",
  event: "events",
  song: "songs",
  player: "songs",
  gacha: "gacha",
  gachaPool: "gacha",
  virtualLive: "live",
  mysekaiMaterial: "materials",
  mysekaiFixture: "fixtures",
  costume: "costumes",
  unit: "characters",
  model: "characters"
};

const stories: Record<StoryKind, Destination> = {
  event: "events",
  card: "cards",
  live: "live",
  unit: "characters",
  character: "characters"
};

/** Sidebar context only: a detail keeps its own page title, URL and history entry. */
export function sidebarDetail(pathname: string): Destination | null {
  const layer = contentLayerFor(pathname);
  if (layer === "reader") {
    const kind = pathname.split("/")[3];
    return isStoryKind(kind) ? stories[kind] : null;
  }
  return layer ? (details[layer] ?? null) : null;
}
