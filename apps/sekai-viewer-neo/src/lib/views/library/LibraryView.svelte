<script lang="ts">
  // Library (spec II.2 and II.4): the search field on top (the header's on desktops), the tabs
  // (All, then every category), then All's results across categories or one category's list.
  // `/library?cat=…&q=…&<filters>`; no `cat` is All.
  import SearchSuggest from "#lib/components/SearchSuggest.svelte";
  import magnify from "@iconify-icons/mdi/magnify";
  import type { Region } from "@platform/sekai-domain";
  import { onMount } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import Icon from "#lib/components/Icon.svelte";
  import PinButton from "#lib/components/PinButton.svelte";
  import { libraryDestination } from "#lib/prefs/pins.js";
  import { useText } from "#lib/i18n/context.js";
  import { pageUrl } from "#lib/layers/controller.js";
  import Tabs from "#lib/components/content/Tabs.svelte";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import { takeSearchFocusRequest } from "#lib/search-focus.js";
  import type { AllData } from "#lib/server/loaders/find.js";
  import type { LibraryPage } from "#lib/server/loaders/library.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import ExtraList from "../extra/ExtraList.svelte";
  import { isExtraCategory, type ExtraCategory } from "../extra/extra-query.js";
  import LibraryAll from "./LibraryAll.svelte";
  import { libraryMemory, recordLibraryVisit } from "./library-memory.svelte.js";
  import { rememberVisit, rememberedTabHref, tabOfParams, type Tab } from "./library-memory.js";
  import { allTabs } from "./library-tabs.js";
  import LibraryList from "./LibraryList.svelte";
  import {
    librarySearchHref,
    parseAllQuery,
    parseLibraryQuery,
    type LibraryCategory,
    type LibraryQuery
  } from "./library-query.js";

  let {
    data
  }: {
    data:
      | ({ tab: "all" } & AllData)
      | { tab: LibraryCategory; region: Region; query: LibraryQuery; page: LibraryPage }
      | { tab: ExtraCategory; region: Region; extra: ExtraPageData };
  } = $props();
  const text = useText();

  // The tabs and the field show the address being loaded; the results are the loaded ones.
  const pending = $derived(pendingUrl("/library"));
  const tab = $derived(pending ? tabOfParams(pending.searchParams) : data.tab);
  const q = $derived.by(() => {
    if (isExtraCategory(tab)) {
      return (pending ?? pageUrl()).searchParams.get("q")?.trim() ?? "";
    }
    if (pending) {
      return (
        tab === "all"
          ? parseAllQuery(pending.searchParams)
          : parseLibraryQuery(pending.searchParams)
      ).q;
    }
    return "extra" in data ? "" : data.query.q;
  });

  const tabLabel = (value: Tab): string =>
    text().t(allTabs.find((item) => item.tab === value)?.labelKey ?? "nav.library");
  const desktop = new MediaQuery("min-width: 64rem", false);
  const categories = $derived(
    allTabs.map((item) => ({ value: item.tab, label: text().t(item.labelKey) }))
  );

  // A tab opens with the conditions in force that it takes (characters, attribute, unit, text)
  // and its own filters and sort as it was left (`library-memory.ts`).
  const visited = $derived((pending ?? pageUrl()).searchParams);
  const destination = $derived(libraryDestination(visited));
  const memory = $derived(rememberVisit(libraryMemory(), visited));
  $effect(() => recordLibraryVisit(visited));
  const tabHref = (value: Tab): string => rememberedTabHref(value, memory);

  // The phone's own field (the layout focuses `#library-query`; desktops use the header's). It
  // follows the address; typing overrides it until the address changes again.
  let field = $state<HTMLInputElement>();
  let fieldFocused = $state(false);
  let typed = $derived(q);
  onMount(() => {
    if (takeSearchFocusRequest()) field?.focus();
  });
  const search = (): void => {
    navigate(librarySearchHref(typed, pending ?? pageUrl()), { replace: true, reset: false });
  };
</script>

<svelte:head
  ><title
    >{text().f("page.title", {
      page: data.tab === "all" ? text().t("nav.library") : tabLabel(data.tab)
    })}</title
  ></svelte:head
>

<div
  data-reveal
  class="relative flex w-full flex-col gap-4 px-4 pt-4 pb-8 lg:pt-8 lg:pl-8 lg:pr-16"
>
  <h1 class="sr-only">{text().t("nav.library")}</h1>

  <form
    role="search"
    class="relative z-40 mr-13 lg:hidden"
    onsubmit={(event) => {
      event.preventDefault();
      field?.blur();
    }}
    onfocusin={() => (fieldFocused = true)}
    onfocusout={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) fieldFocused = false;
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
        id="library-query"
        name="q"
        type="search"
        autocomplete="off"
        enterkeyhint="search"
        class="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        placeholder={text().t("search.placeholder")}
        oninput={search}
      />
    </label>
    <SearchSuggest
      value={typed}
      open={fieldFocused}
      input={field}
      onpick={(value) => {
        typed = value;
        search();
      }}
    />
  </form>

  {#if destination && !pending}
    <div class="absolute top-4.5 right-4 lg:top-8 lg:right-3">
      <PinButton {destination} />
    </div>
  {/if}

  <!-- Re-centre after translated labels replace English or the hidden strip becomes visible. -->
  <div class="lg:hidden">
    {#key desktop.current ? null : categories}
      <Tabs
        label={text().t("library.categories")}
        tabs={categories}
        value={tab}
        href={tabHref}
        class="-mx-4 px-4"
      />
    {/key}
  </div>

  <div class="flex min-w-0 flex-col gap-4" data-results={tab !== data.tab || undefined}>
    {#key data.tab}
      {#if data.tab === "all"}
        <LibraryAll {data} />
      {:else if "extra" in data}
        <ExtraList data={data.extra} />
      {:else}
        <LibraryList {data} catLabel={tabLabel(data.tab)} />
      {/if}
    {/key}
  </div>
</div>
