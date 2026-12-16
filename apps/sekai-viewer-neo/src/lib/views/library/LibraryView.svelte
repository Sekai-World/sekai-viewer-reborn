<script lang="ts">
  import { eventHiddenUntil, hiddenUntil } from "#lib/spoilers.js";
  // Library (spec II.4): every category as a dense list on phones and a sortable table on
  // desktops; image categories as grids. `/library?cat=…&sort=…&order=…&<filters>`.
  import sortIcon from "@iconify-icons/mdi/swap-vertical";
  import {
    cardAttributes,
    cardRarities,
    characterIds,
    isUnitCode,
    musicAssetServer,
    unitCodes,
    unitColorByCode,
    type Region
  } from "@platform/sekai-domain";
  import { untrack } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import {
    attrColors,
    attrName,
    characterName,
    eventTypeName,
    rarityName,
    skillName,
    unitName
  } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDate, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import { navigate } from "#lib/navigate.js";
  import type { LibraryPage } from "#lib/server/loaders/library.js";
  import { eventDays, isOngoing } from "./event-time.js";
  import LayerLink from "../LayerLink.svelte";
  import CardRow from "./CardRow.svelte";
  import ContentRow from "./ContentRow.svelte";
  import EventRowView from "./EventRowView.svelte";
  import ShowMore from "./ShowMore.svelte";
  import SongRowView from "./SongRowView.svelte";
  import SpoilerTile from "./SpoilerTile.svelte";
  import Thumb from "./Thumb.svelte";
  import {
    categoryFilters,
    eventTypes,
    libraryParams,
    liveTypes,
    moreHref,
    parseLibraryQuery,
    sortOptions,
    type LibraryCategory,
    type LibraryQuery,
    type SortOption
  } from "./library-query.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import { MoreList } from "./more-list.svelte.js";

  let { data }: { data: { region: Region; query: LibraryQuery; page: LibraryPage } } = $props();
  const text = useText();

  // The controls show the query being loaded; the rows are the loaded ones (`data.page`).
  const pending = $derived(pendingUrl("/library"));
  const query = $derived(pending ? parseLibraryQuery(pending.searchParams) : data.query);
  const region = $derived(data.region);
  const cat = $derived(query.cat);
  const now = Date.now();

  const groups: readonly {
    readonly labelKey: string;
    readonly items: readonly { readonly cat: LibraryCategory; readonly labelKey: string }[];
  }[] = [
    {
      labelKey: "library.group.content",
      items: [
        { cat: "cards", labelKey: "library.cat.cards" },
        { cat: "songs", labelKey: "library.cat.songs" },
        { cat: "events", labelKey: "library.cat.events" },
        { cat: "gacha", labelKey: "library.cat.gacha" },
        { cat: "live", labelKey: "library.cat.live" }
      ]
    },
    {
      labelKey: "library.group.collection",
      items: [
        { cat: "costumes", labelKey: "library.cat.costumes" },
        { cat: "honors", labelKey: "library.cat.honors" },
        { cat: "stamps", labelKey: "library.cat.stamps" },
        { cat: "comics", labelKey: "library.cat.comics" }
      ]
    }
  ];
  const allCategories = groups.flatMap((group) => group.items);
  const catLabel = $derived(
    text().t(allCategories.find((item) => item.cat === cat)?.labelKey ?? "nav.library")
  );

  const liveTypeKeys: Readonly<Record<string, string>> = {
    normal: "library.liveType.normal",
    cheerful_carnival: "library.liveType.cheerful_carnival",
    solo_virtual_live: "library.liveType.solo_virtual_live",
    streaming: "library.liveType.streaming",
    virtual_message: "library.liveType.virtual_message",
    beginner: "library.liveType.beginner"
  };
  const liveTypeName = (type: string | null): string =>
    type && liveTypeKeys[type] ? text().t(liveTypeKeys[type]) : "—";

  const go = (change: Partial<LibraryQuery>): void => {
    navigate(`/library?${libraryParams({ ...query, ...change, page: 1 }).toString()}`, {
      replace: true,
      reset: false
    });
  };

  // ---- sorting ----
  const options = $derived(sortOptions[cat]);
  const sortLabel = (option: SortOption | null): string =>
    option ? text().t(option.labelKey) : "—";
  const cycleSort = (): void => {
    if (options.length < 2) return;
    const index = options.findIndex(
      (option) => option.key === query.sort?.key && option.order === query.sort.order
    );
    go({ sort: options[(index + 1) % options.length] });
  };
  /** Sorts a table by `key`: first its default order, then the other. */
  const sortBy = (key: string): void => {
    const same = options.filter((option) => option.key === key);
    if (same.length === 0) return;
    const current = same.findIndex((option) => option.order === query.sort?.order);
    go({
      sort: query.sort?.key === key && same.length > 1 ? same[(current + 1) % same.length] : same[0]
    });
  };
  const ariaSort = (key: string): "ascending" | "descending" | "none" =>
    query.sort?.key === key ? (query.sort.order === "asc" ? "ascending" : "descending") : "none";

  // ---- filters ----
  const filters = $derived(categoryFilters[cat]);
  const filterCount = $derived(
    [
      query.characters.length > 0,
      query.attr,
      query.rarity,
      query.unit,
      query.type,
      query.ongoing
    ].filter(Boolean).length
  );
  let filtersOpen = $state(false);
  const types = $derived<readonly string[]>(
    cat === "events" ? eventTypes : cat === "live" ? liveTypes : []
  );
  const typeName = (type: string): string =>
    cat === "events" ? eventTypeName(text(), type) : liveTypeName(type);

  // ---- rows, with "show more" ----
  const list = new MoreList<unknown>(
    untrack(() => data.page),
    () => ""
  );
  $effect.pre(() => {
    const current = data.query;
    const href = (page: number): string => moreHref(current, page, region);
    list.reset(data.page, href);
  });
  // Unreleased cards, songs, costumes and events stay in place as dated placeholders.
  const rows = <T,>(): T[] => list.items as T[];

  const gridCats: ReadonlySet<LibraryCategory> = new Set(["costumes", "stamps", "comics"]);
  const thClass = "px-3 py-2 text-left text-xs font-bold whitespace-nowrap text-muted";
  const tdClass = "px-3 py-2";
</script>

{#snippet sortHeader(key: string, labelKey: string)}
  <th scope="col" class={thClass} aria-sort={ariaSort(key)}>
    <button
      type="button"
      class="inline-flex items-center gap-1 hover:text-hi"
      onclick={() => sortBy(key)}
    >
      {text().t(labelKey)}
      <span aria-hidden="true" class={query.sort?.key === key ? "text-hi" : "opacity-40"}
        >{query.sort?.key === key && query.sort.order === "asc" ? "▲" : "▼"}</span
      >
    </button>
  </th>
{/snippet}

{#snippet plainHeader(labelKey: string, srOnly = false)}
  <th scope="col" class={thClass}>
    <span class={srOnly ? "sr-only" : ""}>{text().t(labelKey)}</span>
  </th>
{/snippet}

{#snippet spoilerRow(at: number, span: number)}
  <tr class="border-b border-line last:border-b-0">
    <td colspan={span} class="{tdClass} text-muted">
      <span class="flex items-center gap-3">
        <span class="lanes size-12 shrink-0 border border-dashed border-line2" aria-hidden="true"
        ></span>
        <span class="flex-1 font-bold">{text().t("spoilers.placeholder")}</span>
        <span class="font-mono text-xs"
          >{text().f("spoilers.placeholder.date", { date: formatDate(at, text().locale) })}</span
        >
      </span>
    </td>
  </tr>
{/snippet}

{#snippet stretched(href: string, label: string)}
  <LayerLink {href} class="font-bold before:absolute before:inset-0 hover:text-hi"
    >{label}</LayerLink
  >
{/snippet}

<svelte:head><title>{text().f("page.title", { page: catLabel })}</title></svelte:head>

<div
  data-reveal
  class="flex w-full flex-col gap-4 px-4 pt-4 pb-8 lg:grid lg:grid-cols-[156px_minmax(0,1fr)] lg:gap-6 lg:px-8 lg:pt-8"
>
  <h1 class="sr-only">{text().t("nav.library")}</h1>

  <!-- Categories: chips on phones, a grouped list on desktops. -->
  <nav aria-label={text().t("library.categories")} class="lg:hidden">
    <ul class="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4">
      {#each allCategories as item (item.cat)}
        <li>
          <a
            href={`/library?cat=${item.cat}`}
            aria-current={item.cat === cat ? "page" : undefined}
            class={[
              "chamfer press inline-flex min-h-10 items-center px-3.5 text-sm font-bold whitespace-nowrap",
              item.cat === cat ? "bg-brand text-brand-fg" : "bg-surf ring-1 ring-line2 ring-inset"
            ]}
            data-sveltekit-reset="false"
            use:hit>{text().t(item.labelKey)}</a
          >
        </li>
      {/each}
    </ul>
  </nav>
  <nav aria-label={text().t("library.categories")} class="hidden lg:block">
    <div class="sticky top-[calc(var(--shell-top)+2rem)] flex flex-col gap-4">
      {#each groups as group (group.labelKey)}
        <div class="flex flex-col gap-1">
          <h2 class="px-3 text-xs font-bold text-muted">{text().t(group.labelKey)}</h2>
          <ul class="flex flex-col gap-0.5">
            {#each group.items as item (item.cat)}
              <li>
                <a
                  href={`/library?cat=${item.cat}`}
                  aria-current={item.cat === cat ? "page" : undefined}
                  class={[
                    "chamfer press flex min-h-10 items-center px-3 text-sm font-bold",
                    item.cat === cat ? "bg-brand text-brand-fg" : "hover:text-hi"
                  ]}>{text().t(item.labelKey)}</a
                >
              </li>
            {/each}
          </ul>
        </div>
      {/each}
    </div>
  </nav>

  <div class="flex min-w-0 flex-col gap-3">
    <div class="flex flex-wrap items-center gap-2">
      {#if options.length > 1}
        <button
          type="button"
          class="chamfer press inline-flex min-h-10 items-center gap-1.5 bg-surf px-3 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
          use:hit
          onclick={cycleSort}
        >
          {text().f("library.sortBy", { sort: sortLabel(query.sort) })}
          <Icon icon={sortIcon} size={16} />
        </button>
      {/if}
      {#if filters.length > 0}
        <button
          type="button"
          class={[
            "chamfer press inline-flex min-h-10 items-center px-3 text-sm font-bold lg:hidden",
            filterCount > 0 ? "bg-brand text-brand-fg" : "bg-surf ring-1 ring-line2 ring-inset"
          ]}
          aria-expanded={filtersOpen}
          aria-controls="library-filters"
          onclick={() => (filtersOpen = !filtersOpen)}
          >{text().f("library.filterCount", { count: filterCount })}</button
        >
      {/if}
      <span class="ml-auto font-mono text-xs text-muted" role="status"
        >{text().f("library.count", { count: list.total })}</span
      >
    </div>

    {#if filters.length > 0}
      <div
        id="library-filters"
        class={[
          "flex-col gap-2 border border-line bg-surf p-3 lg:flex lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-5",
          filtersOpen ? "flex" : "hidden"
        ]}
      >
        {#if filters.includes("character")}
          <label class="flex flex-wrap items-center gap-2 text-sm">
            <span class="text-xs font-bold text-muted">{text().t("library.filter.character")}</span>
            <select
              class="min-h-10 border border-line2 bg-surf px-2 text-sm"
              value={String(query.characters[0] ?? "")}
              onchange={(event) => {
                const value = Number(event.currentTarget.value);
                go({ characters: value ? [value] : [] });
              }}
            >
              <option value="">{text().t("library.filter.anyCharacter")}</option>
              {#each characterIds as id (id)}
                <option value={String(id)}>{characterName(text(), id)}</option>
              {/each}
            </select>
          </label>
        {/if}
        {#if filters.includes("rarity")}
          <div
            class="flex flex-wrap gap-1.5"
            role="group"
            aria-label={text().t("library.col.rarity")}
          >
            {#each cardRarities as rarity (rarity)}
              <Chip
                pressed={query.rarity === rarity}
                onclick={() => go({ rarity: query.rarity === rarity ? null : rarity })}
                >{rarityName(text(), rarity)}</Chip
              >
            {/each}
          </div>
        {/if}
        {#if filters.includes("attr")}
          <div
            class="flex flex-wrap gap-1.5"
            role="group"
            aria-label={text().t("library.col.attr")}
          >
            {#each cardAttributes as attr (attr)}
              <Chip
                pressed={query.attr === attr}
                dot={attrColors[attr]}
                onclick={() => go({ attr: query.attr === attr ? null : attr })}
                >{attrName(text(), attr)}</Chip
              >
            {/each}
          </div>
        {/if}
        {#if filters.includes("unit")}
          <div
            class="flex flex-wrap gap-1.5"
            role="group"
            aria-label={text().t("library.col.unit")}
          >
            {#each unitCodes as unit (unit)}
              <Chip
                pressed={query.unit === unit}
                dot={unitColorByCode[unit]}
                onclick={() => go({ unit: query.unit === unit ? null : unit })}
                >{unitName(text(), unit)}</Chip
              >
            {/each}
          </div>
        {/if}
        {#if filters.includes("type")}
          <div
            class="flex flex-wrap gap-1.5"
            role="group"
            aria-label={text().t("library.col.type")}
          >
            {#each types as type (type)}
              <Chip
                pressed={query.type === type}
                onclick={() => go({ type: query.type === type ? null : type })}
                >{typeName(type)}</Chip
              >
            {/each}
          </div>
        {/if}
        {#if filters.includes("ongoing")}
          <div class="flex flex-wrap gap-1.5">
            <Chip pressed={query.ongoing} onclick={() => go({ ongoing: !query.ongoing })}
              >{text().t("library.filter.ongoing")}</Chip
            >
          </div>
        {/if}
        {#if filterCount > 0}
          <button
            type="button"
            class="self-start text-sm font-bold text-hi hover:underline"
            onclick={() =>
              go({
                characters: [],
                attr: null,
                rarity: null,
                unit: null,
                type: null,
                ongoing: false
              })}>{text().t("library.filter.clear")}</button
          >
        {/if}
      </div>
    {/if}

    <div data-results class="flex flex-col gap-3">
      {#if list.items.length === 0}
        <p class="border border-line bg-surf px-4 py-6 text-sm text-muted">
          {text().t("content.empty")}
        </p>
      {:else if gridCats.has(data.page.cat)}
        <ul
          class={[
            "grid gap-3",
            data.page.cat === "stamps"
              ? "grid-cols-4 sm:grid-cols-6 lg:grid-cols-[repeat(auto-fill,minmax(112px,1fr))]"
              : "grid-cols-3 sm:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]"
          ]}
        >
          {#if data.page.cat === "costumes"}
            {#each rows<(typeof data.page.items)[number]>() as costume (costume.id)}
              {@const until = hiddenUntil(costume)}
              <li class="flex flex-col gap-1">
                {#if until !== null}
                  <SpoilerTile at={until} />
                {:else}
                  <Thumb
                    src={assets.costumeThumbnail(costume.thumbnailAssetBundleName, "jp")}
                    alt={costume.name}
                    fit="contain"
                    class="lanes aspect-square border border-line bg-surf"
                  />
                  <span class="line-clamp-2 text-xs font-bold">{costume.name}</span>
                  {#if costume.designer}
                    <span class="truncate text-[11px] text-muted"
                      >{text().f("library.costume.designer", { name: costume.designer })}</span
                    >
                  {/if}
                {/if}
              </li>
            {/each}
          {:else if data.page.cat === "stamps"}
            {#each rows<(typeof data.page.items)[number]>() as stamp (stamp.id)}
              <li class="flex flex-col gap-1">
                <Thumb
                  src={assets.stamp(stamp.assetBundleName, region)}
                  alt={stamp.name}
                  fit="contain"
                  class="aspect-square border border-line bg-surf"
                />
                <span class="line-clamp-2 text-[11px] text-muted">{stamp.name}</span>
              </li>
            {/each}
          {:else if data.page.cat === "comics"}
            {#each rows<(typeof data.page.items)[number]>() as comic (comic.id)}
              <li class="flex flex-col gap-1">
                <a
                  href={assets.comic(comic.assetBundleName, region) ?? undefined}
                  target="_blank"
                  rel="noopener"
                  class="block hover:outline-2 hover:outline-hi"
                >
                  <Thumb
                    src={assets.comic(comic.assetBundleName, region)}
                    alt={comic.title}
                    fit="contain"
                    class="aspect-square border border-line bg-surf"
                  />
                </a>
                <span class="line-clamp-2 text-xs font-bold">{comic.title}</span>
              </li>
            {/each}
          {/if}
        </ul>
      {:else if data.page.cat === "honors"}
        <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:grid-cols-2">
          {#each rows<(typeof data.page.items)[number]>() as honor (honor.id)}
            <li class="flex min-h-16 items-center gap-3 bg-surf px-4 py-2">
              {#if honor.assetBundleName && honor.honorType !== "event"}
                <Thumb
                  src={assets.url("jp", `honor/${honor.assetBundleName}/degree_main.webp`)}
                  fit="contain"
                  class="aspect-19/4 w-32 bg-transparent"
                />
              {/if}
              <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="truncate font-bold">{honor.name}</span>
                <span class="truncate text-xs text-muted"
                  >{[honor.groupName !== honor.name ? honor.groupName : null, honor.description]
                    .filter(Boolean)
                    .join(" · ")}</span
                >
              </span>
            </li>
          {/each}
        </ul>
      {:else}
        <!-- Phones: dense rows. -->
        <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:hidden">
          {#if data.page.cat === "cards"}
            {#each rows<(typeof data.page.items)[number]>() as card (card.id)}
              <li><CardRow {card} {region} /></li>
            {/each}
          {:else if data.page.cat === "songs"}
            {#each rows<(typeof data.page.items)[number]>() as song (song.id)}
              <li><SongRowView {song} {region} /></li>
            {/each}
          {:else if data.page.cat === "events"}
            {#each rows<(typeof data.page.items)[number]>() as event (event.id)}
              <li><EventRowView {event} {region} onAir={isOngoing(event, now)} /></li>
            {/each}
          {:else if data.page.cat === "gacha"}
            {#each rows<(typeof data.page.items)[number]>() as gacha (gacha.id)}
              <li>
                <ContentRow
                  href={`/gacha/${region}/${gacha.id}`}
                  title={gacha.name}
                  meta={`${formatDate(gacha.startAt, text().locale)} – ${formatDate(gacha.endAt, text().locale)}`}
                >
                  {#snippet thumb()}
                    <Thumb src={assets.gachaBanner(gacha.id, region)} class="aspect-2/1 w-24" />
                  {/snippet}
                </ContentRow>
              </li>
            {/each}
          {:else if data.page.cat === "live"}
            {#each rows<(typeof data.page.items)[number]>() as live (live.id)}
              <li>
                <ContentRow
                  href={`/live/${region}/${live.id}`}
                  title={live.name}
                  meta={liveTypeName(live.virtualLiveType)}
                  value={formatDate(live.startAt, text().locale)}
                >
                  {#snippet thumb()}
                    <Thumb
                      src={assets.virtualLiveBanner(live.assetBundleName, region)}
                      class="aspect-2/1 w-24"
                    />
                  {/snippet}
                </ContentRow>
              </li>
            {/each}
          {/if}
        </ul>

        <!-- Desktops: a sortable table; a row opens its layer, the table keeps its place. -->
        <div class="hidden overflow-x-auto border border-line bg-surf lg:block">
          <table class="w-full border-collapse text-sm">
            {#if data.page.cat === "cards"}
              <thead class="border-b border-line">
                <tr>
                  {@render plainHeader("library.col.compare", true)}
                  {@render plainHeader("library.col.art", true)}
                  {@render sortHeader("prefix", "library.col.name")}
                  {@render plainHeader("library.col.character")}
                  {@render plainHeader("library.col.rarity")}
                  {@render plainHeader("library.col.attr")}
                  {@render plainHeader("library.col.skill")}
                  {@render sortHeader("releaseAt", "library.col.debut")}
                </tr>
              </thead>
              <tbody>
                {#each rows<(typeof data.page.items)[number]>() as card (card.id)}
                  {@const until = hiddenUntil(card)}
                  {#if until !== null}
                    {@render spoilerRow(until, 8)}
                  {:else}
                    <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                      <td class="{tdClass} relative z-10 w-10">
                        <input
                          type="checkbox"
                          class="size-5 accent-(--brand)"
                          checked={local.inCompare(card.id)}
                          aria-label={text().f("library.compare.select", { name: card.prefix })}
                          onchange={() => local.toggleCompare(card.id)}
                        />
                      </td>
                      <td class="{tdClass} w-16"
                        ><CardThumb
                          {card}
                          {region}
                          class="w-12"
                          ring={local.isOshi(card.characterId ?? 0)}
                        /></td
                      >
                      <td class={tdClass}
                        >{@render stretched(`/card/${region}/${card.id}`, card.prefix)}</td
                      >
                      <td class="{tdClass} whitespace-nowrap"
                        >{characterName(text(), card.characterId)}</td
                      >
                      <td class="{tdClass} whitespace-nowrap font-mono"
                        >{rarityName(text(), card.rarity)}</td
                      >
                      <td class="{tdClass} whitespace-nowrap">
                        <span class="inline-flex items-center gap-1.5">
                          <span
                            class="size-2.5 rotate-45"
                            style:background={attrColors[card.attr ?? ""]}
                            aria-hidden="true"
                          ></span>
                          {attrName(text(), card.attr)}
                        </span>
                      </td>
                      <td class="{tdClass} whitespace-nowrap"
                        >{skillName(text(), card.skillKind)}</td
                      >
                      <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                        >{formatDate(card.releaseAt, text().locale)}</td
                      >
                    </tr>
                  {/if}
                {/each}
              </tbody>
            {:else if data.page.cat === "songs"}
              <thead class="border-b border-line">
                <tr>
                  {@render plainHeader("library.col.art", true)}
                  {@render sortHeader("pronunciation", "library.col.title")}
                  {@render plainHeader("library.col.unit")}
                  {@render plainHeader("library.col.composer")}
                  {@render plainHeader("library.col.master")}
                  {@render plainHeader("library.col.append")}
                  {@render sortHeader("publishedAt", "library.col.released")}
                </tr>
              </thead>
              <tbody>
                {#each rows<(typeof data.page.items)[number]>() as song (song.id)}
                  {@const until = hiddenUntil(song)}
                  {#if until !== null}
                    {@render spoilerRow(until, 7)}
                  {:else}
                    <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                      <td class="{tdClass} w-16">
                        <Thumb
                          src={assets.musicJacket(
                            song.assetBundleName,
                            musicAssetServer(region, song.availableRegions)
                          )}
                          class="size-12"
                        />
                      </td>
                      <td class={tdClass}
                        >{@render stretched(`/music/${region}/${song.id}`, song.title)}</td
                      >
                      <td class="{tdClass} whitespace-nowrap">
                        {#if song.unit}
                          <span class="inline-flex items-center gap-1.5">
                            <span
                              class="h-4 w-1.5"
                              style:background={unitColorByCode[song.unit]}
                              aria-hidden="true"
                            ></span>
                            {unitName(text(), song.unit)}
                          </span>
                        {:else}—{/if}
                      </td>
                      <td class={tdClass}>{song.composer ?? "—"}</td>
                      <td class="{tdClass} font-mono">{song.masterLevel ?? "—"}</td>
                      <td class="{tdClass} font-mono">{song.appendLevel ?? "—"}</td>
                      <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                        >{formatDate(song.publishedAt, text().locale)}</td
                      >
                    </tr>
                  {/if}
                {/each}
              </tbody>
            {:else if data.page.cat === "events"}
              <thead class="border-b border-line">
                <tr>
                  {@render plainHeader("library.col.art", true)}
                  {@render plainHeader("library.col.name")}
                  {@render plainHeader("library.col.type")}
                  {@render plainHeader("library.col.unit")}
                  {@render sortHeader("startAt", "library.col.start")}
                  {@render plainHeader("library.col.days")}
                </tr>
              </thead>
              <tbody>
                {#each rows<(typeof data.page.items)[number]>() as event (event.id)}
                  {@const until = eventHiddenUntil(event)}
                  {#if until !== null}
                    {@render spoilerRow(until, 6)}
                  {:else}
                    <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                      <td class="{tdClass} w-28"
                        ><Thumb
                          src={assets.eventBanner(event.assetBundleName, region)}
                          class="aspect-2/1 w-24"
                        /></td
                      >
                      <td class={tdClass}
                        >{@render stretched(`/event/${region}/${event.id}`, event.name)}</td
                      >
                      <td class="{tdClass} whitespace-nowrap"
                        >{eventTypeName(text(), event.eventType)}</td
                      >
                      <td class="{tdClass} whitespace-nowrap"
                        >{isUnitCode(event.unit) ? unitName(text(), event.unit) : "—"}</td
                      >
                      <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                        >{formatDate(event.startAt, text().locale)}</td
                      >
                      <td class="{tdClass} font-mono"
                        >{formatNumber(eventDays(event), text().locale)}</td
                      >
                    </tr>
                  {/if}
                {/each}
              </tbody>
            {:else if data.page.cat === "gacha"}
              <thead class="border-b border-line">
                <tr>
                  {@render plainHeader("library.col.art", true)}
                  {@render plainHeader("library.col.name")}
                  {@render sortHeader("startAt", "library.col.start")}
                  {@render plainHeader("library.col.end")}
                </tr>
              </thead>
              <tbody>
                {#each rows<(typeof data.page.items)[number]>() as gacha (gacha.id)}
                  <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                    <td class="{tdClass} w-28"
                      ><Thumb
                        src={assets.gachaBanner(gacha.id, region)}
                        class="aspect-2/1 w-24"
                      /></td
                    >
                    <td class={tdClass}
                      >{@render stretched(`/gacha/${region}/${gacha.id}`, gacha.name)}</td
                    >
                    <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                      >{formatDate(gacha.startAt, text().locale)}</td
                    >
                    <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                      >{formatDate(gacha.endAt, text().locale)}</td
                    >
                  </tr>
                {/each}
              </tbody>
            {:else if data.page.cat === "live"}
              <thead class="border-b border-line">
                <tr>
                  {@render plainHeader("library.col.art", true)}
                  {@render sortHeader("name", "library.col.name")}
                  {@render plainHeader("library.col.type")}
                  {@render sortHeader("startAt", "library.col.start")}
                  {@render plainHeader("library.col.end")}
                </tr>
              </thead>
              <tbody>
                {#each rows<(typeof data.page.items)[number]>() as live (live.id)}
                  <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                    <td class="{tdClass} w-28">
                      <Thumb
                        src={assets.virtualLiveBanner(live.assetBundleName, region)}
                        class="aspect-2/1 w-24"
                      />
                    </td>
                    <td class={tdClass}
                      >{@render stretched(`/live/${region}/${live.id}`, live.name)}</td
                    >
                    <td class="{tdClass} whitespace-nowrap">{liveTypeName(live.virtualLiveType)}</td
                    >
                    <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                      >{formatDate(live.startAt, text().locale)}</td
                    >
                    <td class="{tdClass} whitespace-nowrap font-mono text-xs"
                      >{formatDate(live.endAt, text().locale)}</td
                    >
                  </tr>
                {/each}
              </tbody>
            {/if}
          </table>
        </div>
      {/if}

      <ShowMore {list} />
    </div>

    {#if cat === "cards" && local.data.compare.length > 0}
      <div
        class="sticky bottom-4 z-20 hidden items-center gap-3 self-start bg-brand py-2 pr-2 pl-4 text-brand-fg chamfer lg:flex"
        role="region"
        aria-label={text().t("library.compare.label")}
      >
        <span class="text-sm font-bold"
          >{text().f("library.compare.ticked", { count: local.data.compare.length })}</span
        >
        <a
          href="/me?tab=compare"
          class="chamfer press min-h-9 bg-surf px-3 py-1.5 text-sm font-bold text-fg"
          >{text().t("library.compare.open")} →</a
        >
        <button
          type="button"
          class="min-h-9 px-2 text-sm font-bold underline-offset-2 hover:underline"
          onclick={() => local.set("compare", [])}>{text().t("library.compare.clear")}</button
        >
      </div>
    {/if}
  </div>
</div>
