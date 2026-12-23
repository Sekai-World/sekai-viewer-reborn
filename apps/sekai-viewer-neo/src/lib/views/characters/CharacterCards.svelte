<script lang="ts">
  import type { Region } from "@platform/sekai-domain";
  import checkIcon from "@iconify-icons/mdi/check";
  import Icon from "#lib/components/Icon.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  import NotOut from "#lib/components/content/NotOut.svelte";
  import { MARKED_THUMB_GRID } from "#lib/components/content/thumb-grid.js";
  import { useText } from "#lib/i18n/context.js";
  import { currentLayers, openOwnCard } from "#lib/layers/controller.js";
  import { MAX_COMPARE, toggle } from "#lib/local/local-data.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import { isUnreleased } from "#lib/spoilers.js";
  import LayerLink from "../LayerLink.svelte";
  import ShowMore from "../library/ShowMore.svelte";
  import type { MoreList } from "../library/more-list.svelte.js";

  let { cards, region }: { cards: MoreList<CardListItem>; region: Region } = $props();
  const text = useText();
  let selection = $state.raw<number[] | null>(null);
  let result = $state<{ action: string; count: number } | null>(null);
  let toolbar: HTMLDivElement;
  let toolbarHeight = $state(0);
  const limitId = $props.id();
  const account = $derived(local.account(region));
  const ids = $derived(selection ?? []);
  const unowned = $derived(ids.filter((id) => !account.isOwned(id)));
  const edit = $derived(ids.length === 1 && !unowned.length);
  const ownedLabel = $derived(
    text().t(edit ? "characters.cardsEditOwned" : "characters.cardsAddOwned")
  );

  // Mixed selections add only missing cards. Removal is a separate, explicit action.
  function listAction(key: "compare" | "favoriteCards") {
    const current = local.data[key];
    const missing = ids.filter((id) => !current.includes(id));
    const remove = missing.length === 0;
    const limited = key === "compare" && current.length + missing.length > MAX_COMPARE;
    const label =
      key === "compare"
        ? text().t(remove ? "characters.cardsRemoveCompare" : "characters.cardsAddCompare")
        : text().t(remove ? "characters.cardsRemoveFavorite" : "characters.cardsAddFavorite");
    return {
      key,
      label,
      limited,
      apply: () => {
        if (limited) return;
        local.set(
          key,
          remove ? current.filter((id) => !ids.includes(id)) : [...current, ...missing]
        );
        finish(label, remove ? ids.length : missing.length);
      }
    };
  }
  const compare = $derived(listAction("compare"));
  const favorite = $derived(listAction("favoriteCards"));

  function finish(action = "", count = 0): void {
    result = count ? { action, count } : null;
    selection = null;
    toolbar.querySelector("button")?.focus({ preventScroll: true });
  }

  function own(): void {
    if (edit) {
      const id = ids[0]!;
      finish();
      openOwnCard(region, id);
    } else {
      const label = ownedLabel;
      const count = account.addOwned(unowned);
      if (count) finish(label, count);
    }
  }

  $effect(() => {
    if (!result) return;
    const timer = setTimeout(() => (result = null), 4000);
    return () => clearTimeout(timer);
  });

  function onkeydown(event: KeyboardEvent): void {
    if (
      !selection ||
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.isComposing ||
      event.repeat ||
      currentLayers().length
    )
      return;
    event.preventDefault();
    finish();
  }
</script>

<svelte:window {onkeydown} />

<div
  bind:this={toolbar}
  bind:offsetHeight={toolbarHeight}
  class={[
    "flex flex-wrap items-center gap-1.5",
    (selection || result) &&
      "sticky top-(--phone-header-height) z-10 bg-bg py-1 lg:top-(--shell-top)"
  ]}
>
  <Button
    size="sm"
    class={selection ? "px-2!" : undefined}
    disabled={!local.loaded}
    aria-expanded={!!selection}
    onclick={() => {
      result = null;
      selection = selection ? null : [];
    }}
  >
    {text().t(selection ? "card.own.cancel" : "characters.cardsSelect")}
  </Button>
  {#if selection}
    <span role="status" class="text-sm font-bold"
      >{text().f("characters.cardsSelected", { count: ids.length })}</span
    >
    {#if ids.length}
      <div
        role="group"
        aria-label={text().t("characters.cardsActions")}
        class="ml-auto grid w-full grid-cols-3 gap-1 sm:flex sm:w-auto [&>button]:min-w-0 [&>button]:px-1.5 [&>button]:leading-tight sm:[&>button]:px-2"
      >
        <Button size="sm" disabled={!edit && !unowned.length} onclick={own}>{ownedLabel}</Button>
        {#each [compare, favorite] as action (action.key)}
          <Button
            size="sm"
            disabled={action.limited}
            aria-describedby={action.limited ? limitId : undefined}
            onclick={action.apply}>{action.label}</Button
          >
        {/each}
      </div>
      {#if compare.limited}
        <span id={limitId} class="w-full text-right text-xs text-muted" role="status"
          >{text().f("characters.cardsCompareLimit", { count: MAX_COMPARE })}</span
        >
      {/if}
    {/if}
  {:else if result}
    <span role="status" class="flex-1 text-sm font-bold text-hi"
      >{text().f("characters.cardsApplied", { action: result.action, count: result.count })}</span
    >
  {:else}
    <span class="ml-auto font-mono text-xs text-muted"
      >{text().f("characters.cardsMeta", { count: cards.total })}</span
    >
  {/if}
</div>

{#snippet thumbnail(card: CardListItem)}
  <CardThumb {card} {region} alt={card.prefix} />
  {#if isUnreleased(card)}<NotOut class="self-start" />{/if}
  <span class="line-clamp-2 text-xs font-bold max-lg:hidden">{card.prefix}</span>
{/snippet}

<div data-results class="flex min-w-0 flex-col gap-3">
  {#if cards.items.length > 0}
    <ul class={[MARKED_THUMB_GRID, "gap-3"]}>
      {#each cards.items as card (card.id)}
        <li>
          {#if selection}
            {@const selected = ids.includes(card.id)}
            <!-- The phone header already has scroll-padding. The toolbar can wrap. -->
            <button
              type="button"
              style:--toolbar-height={`${toolbarHeight}px`}
              class="relative flex w-full scroll-mt-(--toolbar-height) scroll-mb-[calc(var(--dock-space)+var(--compare-space))] flex-col gap-1 text-left hover:text-hi lg:scroll-mt-[calc(var(--shell-top)+var(--toolbar-height))] lg:scroll-mb-(--compare-space)"
              aria-label={card.prefix}
              aria-pressed={selected}
              onclick={() => (selection = toggle(ids, card.id))}
            >
              {@render thumbnail(card)}
              <span
                aria-hidden="true"
                class={[
                  "absolute top-1 right-1 grid size-6 place-items-center border-2 border-surf",
                  selected ? "bg-brand text-brand-fg" : "bg-surf ring-2 ring-muted ring-inset"
                ]}
              >
                {#if selected}<Icon icon={checkIcon} size={18} />{/if}
              </span>
            </button>
          {:else}
            <LayerLink
              href={`/card/${region}/${card.id}`}
              class="flex flex-col gap-1 hover:text-hi"
            >
              {@render thumbnail(card)}
            </LayerLink>
          {/if}
        </li>
      {/each}
    </ul>
    <ShowMore list={cards} />
  {:else}
    <Empty>{text().t("content.empty")}</Empty>
  {/if}
</div>
