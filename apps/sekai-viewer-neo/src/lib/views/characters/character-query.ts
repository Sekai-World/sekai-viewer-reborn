import { isCharacterId } from "@platform/sekai-domain";

const characterTabs = ["overview", "cards", "songs", "story", "events", "profile"] as const;
export type CharacterTab = (typeof characterTabs)[number];

export const parseCharacterTab = (value: string | null): CharacterTab =>
  characterTabs.find((tab) => tab === value) ?? "overview";

/** Old links such as /characters?tab=story opened Miku without a character ID. */
export function characterQuery(params: URLSearchParams) {
  const tab = parseCharacterTab(params.get("tab"));
  const id = Number(params.get("c") ?? (tab === "overview" ? null : 21));
  return { tab, id: isCharacterId(id) ? id : null };
}
