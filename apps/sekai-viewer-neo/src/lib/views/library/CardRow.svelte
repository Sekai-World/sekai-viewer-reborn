<script lang="ts">
  import type { Region } from "@platform/sekai-domain";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import { attrName, characterName, rarityName, skillName } from "#lib/content-labels.js";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { isUnreleased } from "#lib/spoilers.js";
  import ContentRow from "./ContentRow.svelte";

  let { card, region }: { card: CardListItem; region: Region } = $props();
  const text = useText();
</script>

<ContentRow
  href={`/card/${region}/${card.id}`}
  title={card.prefix}
  meta={[
    characterName(text(), card.characterId),
    rarityName(text(), card.rarity),
    attrName(text(), card.attr),
    skillName(text(), card.skillKind)
  ].join(" · ")}
  value={formatDate(card.releaseAt, text().locale)}
>
  {#snippet thumb()}
    <CardThumb {card} {region} class="w-12" ring={local.isOshi(card.characterId ?? 0)} />
  {/snippet}
  {#snippet badge()}
    {#if isUnreleased(card)}<NotOut />{/if}
  {/snippet}
</ContentRow>
