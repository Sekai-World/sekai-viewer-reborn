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
  const addOwned = $derived(text().t("characters.cardsAddOwned"));
  const editOwned = $derived(text().t("characters.cardsEditOwned"));

  // Mixed selections add only missing cards. Removal is a separate, explicit action.
  function listAction(key: "compare" | "favoriteCards") {
    const current = local.data[key];
    const missing = ids.filter((id) => !current.includes(id));
    const remove = ids.length > 0 && missing.length === 0;
    const limited = key === "compare" && current.length + missing.length > MAX_COMPARE;
    const addLabel = text().t(
      key === "compare" ? "characters.cardsAddCompare" : "characters.cardsAddFavorite"
    );
    const removeLabel = text().t(
      key === "compare" ? "characters.cardsRemoveCompare" : "characters.cardsRemoveFavorite"
    );
    return {
      key,
      addLabel,
      removeLabel,
      remove,
      limited,
      apply: () => {
        if (!ids.length || limited) return;
        local.set(
          key,
          remove ? current.filter((id) => !ids.includes(id)) : [...current, ...missing]
        );
        finish(remove ? removeLabel : addLabel, remove ? ids.length : missing.length);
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
    } else if (unowned.length) {
      const count = account.addOwned(unowned);
      if (count) finish(addOwned, count);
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

<!-- Both translations size the same grid cell, even when only one wraps. -->
{#snippet actionLabel(add: string, other: string, alternate: boolean)}
  <span class="grid min-w-0 items-center wrap-anywhere">
    <span class="col-start-1 row-start-1" class:invisible={alternate} aria-hidden={alternate}
      >{add}</span
    >
    <span class="col-start-1 row-start-1" class:invisible={!alternate} aria-hidden={!alternate}
      >{other}</span
    >
  </span>
{/snippet}

<div
  bind:this={toolbar}
  bind:offsetHeight={toolbarHeight}
  class={[
    selection
      ? "selection-bar grid grid-cols-[auto_minmax(0,1fr)] items-center gap-1.5 sm:grid-cols-[auto_minmax(0,1fr)_min(60%,27rem)]"
      : "flex flex-wrap items-center gap-1.5",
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
    <div class="grid items-center">
      <!-- Reserve the limit explanation before a selection can trigger it. -->
      <span
        class="invisible col-start-1 row-start-1 pt-5 text-xs after:content-[attr(data-limit)]"
        data-limit={text().f("characters.cardsCompareLimit", { count: MAX_COMPARE })}
        aria-hidden="true"
      ></span>
      <div class="col-start-1 row-start-1" role="status">
        <span class="block text-sm font-bold tabular-nums"
          >{text().f("characters.cardsSelected", { count: ids.length })}</span
        >
        {#if compare.limited}
          <span id={limitId} class="block text-xs text-muted"
            >{text().f("characters.cardsCompareLimit", { count: MAX_COMPARE })}</span
          >
        {/if}
      </div>
    </div>
    <div
      role="group"
      aria-label={text().t("characters.cardsActions")}
      class="col-span-full grid grid-cols-[1fr_1.2fr_1fr] gap-1 sm:col-span-1 [&>button]:min-w-0 [&>button]:px-1.5 [&>button]:leading-tight sm:[&>button]:px-2"
    >
      <Button size="sm" disabled={!edit && !unowned.length} onclick={own}
        >{@render actionLabel(addOwned, editOwned, edit)}</Button
      >
      {#each [compare, favorite] as action (action.key)}
        <Button
          size="sm"
          disabled={!ids.length || action.limited}
          aria-describedby={action.limited ? limitId : undefined}
          onclick={action.apply}
          >{@render actionLabel(action.addLabel, action.removeLabel, action.remove)}</Button
        >
      {/each}
    </div>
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
              class="selection-tile relative flex w-full scroll-mt-(--toolbar-height) scroll-mb-[calc(var(--dock-space)+var(--compare-space))] flex-col gap-1 text-left hover:text-hi lg:scroll-mt-[calc(var(--shell-top)+var(--toolbar-height))] lg:scroll-mb-(--compare-space)"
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

<style>
  /* With little room between header and dock, let the toolbar scroll away. */
  @media (orientation: landscape) and (height <= 25rem) {
    .selection-bar {
      position: static;
    }
    .selection-tile {
      scroll-margin-top: 0;
    }
  }
</style>
