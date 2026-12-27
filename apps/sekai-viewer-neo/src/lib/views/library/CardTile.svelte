<script lang="ts">
  import type { Region } from "@platform/sekai-domain";
  import ownedIcon from "@iconify-icons/mdi/book-check";
  import compareIcon from "@iconify-icons/mdi/compare-horizontal";
  import heartIcon from "@iconify-icons/mdi/heart";
  import Icon from "#lib/components/Icon.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import { isUnreleased } from "#lib/spoilers.js";
  import LayerLink from "../LayerLink.svelte";

  let { card, region }: { card: CardListItem; region: Region } = $props();
  const text = useText();
  const marks = $derived(
    [
      { active: local.account(region).isOwned(card.id), icon: ownedIcon, key: "card.owned" },
      { active: local.inCompare(card.id), icon: compareIcon, key: "card.compare" },
      { active: local.isFavoriteCard(card.id), icon: heartIcon, key: "card.favorite" }
    ].filter((mark) => mark.active)
  );
</script>

<LayerLink href={`/card/${region}/${card.id}`} class="relative flex flex-col gap-1 hover:text-hi">
  <CardThumb {card} {region} ring={local.isOshi(card.characterId ?? 0)} />
  {#if isUnreleased(card)}<NotOut
      class="max-w-full self-start wrap-anywhere whitespace-normal!"
    />{/if}
  <span class="text-xs font-bold wrap-anywhere max-lg:sr-only lg:line-clamp-2">{card.prefix}</span>
  {#if marks.length}
    <span class="absolute top-0 right-0 flex bg-surf p-0.5 text-hi sm:gap-0.5">
      {#each marks as mark (mark.key)}
        <span title={text().t(mark.key)}>
          <Icon icon={mark.icon} size={12} />
          <span class="sr-only">{text().t(mark.key)}</span>
        </span>
      {/each}
    </span>
  {/if}
</LayerLink>
