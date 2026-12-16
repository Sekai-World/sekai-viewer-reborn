<script lang="ts">
  // Find (spec II.2): conditions composed by tapping (characters, attribute, rarity) and text;
  // the query lives in the URL (`/find?c=17,20&attr=cute&rarity=rarity_4&q=…`). Results: the
  // matching cards, then events the characters lead and songs they sing.
  import close from "@iconify-icons/mdi/close";
  import magnify from "@iconify-icons/mdi/magnify";
  import { cardAttributes, cardRarities } from "@platform/sekai-domain";
  import { onMount, untrack } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { attrColors, attrName, characterName, rarityName } from "#lib/content-labels.js";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { navigate } from "#lib/navigate.js";
  import { takeSearchFocusRequest } from "#lib/search-focus.js";
  import type { FindData } from "#lib/server/loaders/find.js";
  import type { CardListItem } from "#lib/server/loaders/cards.js";
  import CharacterPicker from "../characters/CharacterPicker.svelte";
  import CardRow from "../library/CardRow.svelte";
  import EventRowView from "../library/EventRowView.svelte";
  import ShowMore from "../library/ShowMore.svelte";
  import SongRowView from "../library/SongRowView.svelte";
  import { moreHref } from "../library/library-query.js";
  import { MoreList } from "../library/more-list.svelte.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import { findHref, parseFindQuery, type FindConditions } from "./find-href.js";

  let { data }: { data: FindData } = $props();
  const text = useText();

  // The controls show the conditions being loaded; the results are the loaded ones.
  const pending = $derived(pendingUrl("/find"));
  const query = $derived(pending ? parseFindQuery(pending.searchParams) : data.query);
  const region = $derived(data.region);

  const go = (change: Partial<FindConditions>): void => {
    navigate(findHref({ ...query, ...change }), { replace: true, reset: false });
  };

  const toggleCharacter = (id: number): void =>
    go({
      characters: query.characters.includes(id)
        ? query.characters.filter((item) => item !== id)
        : [...query.characters, id]
    });

  // The phone's own field (the layout focuses `#find-query`). It follows the address; typing
  // overrides it until the address changes again.
  let field = $state<HTMLInputElement>();
  let typed = $derived(query.q);
  onMount(() => {
    if (takeSearchFocusRequest()) field?.focus();
  });

  type Token = { key: string; label: string; remove: () => void };
  const tokens = $derived<Token[]>([
    ...query.characters.map((id) => ({
      key: `c${id}`,
      label: characterName(text(), id),
      remove: () => toggleCharacter(id)
    })),
    ...(query.rarity
      ? [
          {
            key: "rarity",
            label: rarityName(text(), query.rarity),
            remove: () => go({ rarity: null })
          }
        ]
      : []),
    ...(query.attr
      ? [{ key: "attr", label: attrName(text(), query.attr), remove: () => go({ attr: null }) }]
      : []),
    ...(query.q ? [{ key: "q", label: `“${query.q}”`, remove: () => go({ q: "" }) }] : [])
  ]);

  // Me › History offers the last query again.
  $effect(() => {
    if (!local.loaded || data.blank) return;
    const href = findHref(query);
    const label = tokens.map((token) => token.label).join(" · ");
    if (local.data.lastFind?.query === href.slice("/find?".length)) return;
    local.set("lastFind", { query: href.slice("/find?".length), label, at: Date.now() });
  });

  const empty = { items: [], hasNext: false, page: 1, total: 0 };
  const cards = new MoreList<CardListItem>(
    untrack(() => data.cards ?? empty),
    () => ""
  );
  $effect.pre(() => {
    const loadedQuery = data.query;
    const href = (page: number): string => moreHref(loadedQuery, page, region);
    cards.reset(data.cards ?? empty, href);
  });

  const PREVIEW = 5;
  let showAllEvents = $state(false);
  let showAllSongs = $state(false);
  $effect(() => {
    void data;
    showAllEvents = false;
    showAllSongs = false;
  });
</script>

<svelte:head><title>{text().f("page.title", { page: text().t("nav.find") })}</title></svelte:head>

<div
  data-reveal
  class="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-4 pb-8 lg:px-8 lg:pt-8"
>
  <h1 class="sr-only">{text().t("nav.find")}</h1>

  <!-- Phones search here; desktops use the field in the header. -->
  <form
    role="search"
    class="lg:hidden"
    onsubmit={(event) => {
      event.preventDefault();
      field?.blur();
    }}
  >
    <label
      class="flex min-h-12 items-center gap-2 border-2 border-brand bg-surf px-3 focus-within:border-hi"
    >
      <Icon icon={magnify} size={18} class="shrink-0 text-hi" />
      <span class="sr-only">{text().t("search.label")}</span>
      <input
        bind:this={field}
        bind:value={typed}
        id="find-query"
        name="q"
        type="search"
        autocomplete="off"
        enterkeyhint="search"
        class="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        placeholder={text().t("search.placeholder")}
        oninput={() => go({ q: typed })}
      />
    </label>
  </form>

  <div
    class={["flex flex-wrap items-center gap-1.5", tokens.length > 0 ? "min-h-10" : "hidden"]}
    aria-live="polite"
  >
    {#each tokens as token (token.key)}
      <button
        type="button"
        class="chamfer press inline-flex min-h-9 items-center gap-1 bg-brand pr-2 pl-3 text-sm font-bold text-brand-fg"
        aria-label={text().f("find.remove", { label: token.label })}
        onclick={token.remove}
      >
        {token.label}
        <Icon icon={close} size={14} />
      </button>
    {/each}
    {#if tokens.length > 0}
      <button
        type="button"
        class="min-h-9 px-2 text-sm font-bold text-hi hover:underline"
        onclick={() => navigate("/find", { replace: true, reset: false })}
        >{text().t("find.clear")}</button
      >
    {/if}
  </div>

  <section class="flex flex-col gap-2" aria-labelledby="find-characters">
    <h2 id="find-characters" class="text-xs font-bold text-muted">
      {text().t("find.label.characters")}
    </h2>
    <CharacterPicker
      label={text().t("find.label.characters")}
      selected={query.characters}
      ontoggle={toggleCharacter}
      size={40}
    />
  </section>

  <section class="flex flex-col gap-2" aria-labelledby="find-attr">
    <h2 id="find-attr" class="text-xs font-bold text-muted">{text().t("find.label.attrRarity")}</h2>
    <div class="flex flex-wrap gap-1.5">
      {#each cardAttributes as attr (attr)}
        <Chip
          pressed={query.attr === attr}
          dot={attrColors[attr]}
          onclick={() => go({ attr: query.attr === attr ? null : attr })}
          >{attrName(text(), attr)}</Chip
        >
      {/each}
    </div>
    <div class="flex flex-wrap gap-1.5">
      {#each cardRarities as rarity (rarity)}
        <Chip
          pressed={query.rarity === rarity}
          onclick={() => go({ rarity: query.rarity === rarity ? null : rarity })}
          >{rarityName(text(), rarity)}</Chip
        >
      {/each}
    </div>
  </section>

  <div data-results class="flex flex-col gap-5">
    {#if data.cards}
      <Section
        title={text().t("find.cards")}
        meta={text().f("find.cardsMeta", { count: cards.total })}
      >
        {#if cards.items.length > 0}
          <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:grid-cols-2">
            {#each cards.items as card (card.id)}
              <li><CardRow {card} {region} /></li>
            {/each}
          </ul>
          <ShowMore list={cards} />
        {:else}
          <p class="border border-line bg-surf px-4 py-6 text-sm text-muted">
            {text().t("find.noCards")}
          </p>
        {/if}
      </Section>
    {/if}

    {#if data.related}
      {#await data.related}
        <p class="text-sm text-muted" role="status">{text().t("find.loadingRelated")}</p>
      {:then related}
        {#if related.events.length > 0}
          {@const shown = showAllEvents ? related.events : related.events.slice(0, PREVIEW)}
          <Section
            title={text().t("find.events")}
            meta={formatNumber(related.events.length, text().locale)}
          >
            <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:grid-cols-2">
              {#each shown as event (event.id)}
                <li><EventRowView {event} {region} /></li>
              {/each}
            </ul>
            {#if shown.length < related.events.length}
              <button
                type="button"
                class="self-start px-1 text-sm font-bold text-hi hover:underline"
                onclick={() => (showAllEvents = true)}
                >{text().f("find.showAll", { count: related.events.length })}</button
              >
            {/if}
          </Section>
        {/if}
        {#if related.songs.length > 0}
          {@const shown = showAllSongs ? related.songs : related.songs.slice(0, PREVIEW)}
          <Section
            title={text().t("find.songs")}
            meta={formatNumber(related.songs.length, text().locale)}
          >
            <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:grid-cols-2">
              {#each shown as song (song.id)}
                <li><SongRowView {song} {region} value="date" /></li>
              {/each}
            </ul>
            {#if shown.length < related.songs.length}
              <button
                type="button"
                class="self-start px-1 text-sm font-bold text-hi hover:underline"
                onclick={() => (showAllSongs = true)}
                >{text().f("find.showAll", { count: related.songs.length })}</button
              >
            {/if}
          </Section>
        {/if}
      {/await}
    {/if}

    {#if data.query.characters.length > 0}
      <Section title={text().t("find.stories")}>
        <ul class="grid grid-cols-1 gap-px border border-line bg-line lg:grid-cols-2">
          {#each data.query.characters as id (id)}
            <li>
              <a
                href={`/characters?c=${id}&tab=story`}
                class="flex min-h-14 items-center gap-3 bg-surf px-4 py-2 hover:text-hi"
              >
                <span class="min-w-0 flex-1 truncate font-bold"
                  >{text().f("find.storiesOf", { name: characterName(text(), id) })}</span
                >
                <span aria-hidden="true">›</span>
              </a>
            </li>
          {/each}
        </ul>
      </Section>
    {/if}
  </div>
</div>
