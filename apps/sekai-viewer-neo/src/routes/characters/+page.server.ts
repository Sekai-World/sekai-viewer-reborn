import { loadCharacterPage } from "#lib/server/loaders/characters.js";
import { characterQuery } from "#lib/views/characters/character-query.js";
import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ url, fetch }) => {
  const region = pageRegion(url);
  const { tab, id } = characterQuery(url.searchParams);
  if (id === null) return { region, detail: null };
  const detail = await withApi(() =>
    loadCharacterPage(masterApi(fetch), region, {
      id,
      tab,
      rarity: url.searchParams.get("rarity")
    })
  );
  return { region, detail };
};
