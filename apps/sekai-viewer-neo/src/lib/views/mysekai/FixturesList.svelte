<script lang="ts">
  // Library › Fixtures: MySekai furniture as a picture grid, 48 at a time, by genre, sub-genre
  // and tag (series, unit, character), in ID order either way.
  import sortIcon from "@iconify-icons/mdi/swap-vertical";
  import { mysekaiFixturePath, type MysekaiFixtureRow } from "@platform/sekai-domain";
  import { untrack } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import { FIXTURE_GRID } from "#lib/components/content/thumb-grid.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import LayerLink from "../LayerLink.svelte";
  import ShowMore from "../library/ShowMore.svelte";
  import Thumb from "../library/Thumb.svelte";
  import { MoreList } from "../library/more-list.svelte.js";
  import {
    extraHref,
    extraMoreHref,
    parseExtraQuery,
    type FixtureQuery
  } from "../extra/extra-query.js";
  import { mysekaiAsset } from "./mysekai-labels.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "fixtures" }> } = $props();
  const text = useText();

  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending?.searchParams.get("cat") === "fixtures"
      ? (parseExtraQuery("fixtures", pending.searchParams) as FixtureQuery)
      : data.query
  );
  const go = (change: Partial<FixtureQuery>): void =>
    navigate(extraHref({ ...query, ...change, page: 1 }), { replace: true, reset: false });

  const list = new MoreList<MysekaiFixtureRow>(
    untrack(() => data.page),
    () => ""
  );
  $effect.pre(() => {
    const current = data.query;
    const region = data.region;
    list.reset(data.page, (page) => extraMoreHref(current, page, region));
  });

  const genres = $derived(data.filters?.mainGenres ?? []);
  const subGenres = $derived(genres.find((genre) => genre.id === query.genre)?.subGenres ?? []);
  const tagGroups = $derived(
    (["series", "unit", "game_character"] as const)
      .map((type) => ({
        type,
        tags: (data.filters?.tags ?? []).filter((tag) => tag.tagType === type)
      }))
      .filter((group) => group.tags.length > 0)
  );
  const tagGroupKeys = {
    series: { labelKey: "mysekai.fixture.series" },
    unit: { labelKey: "mysekai.fixture.unit" },
    game_character: { labelKey: "mysekai.fixture.character" }
  } as const;

  const selectClass = "min-h-10 max-w-full border border-line2 bg-surf px-2 text-sm";
  const number = (value: string): number | null => (value ? Number(value) : null);
</script>

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-2">
    <button
      type="button"
      class="chamfer press inline-flex min-h-10 items-center gap-1.5 bg-surf px-3 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
      use:hit
      onclick={() => go({ order: query.order === "asc" ? "desc" : "asc" })}
    >
      {text().t(query.order === "asc" ? "mysekai.fixture.idAsc" : "mysekai.fixture.idDesc")}
      <Icon icon={sortIcon} size={16} />
    </button>
    <span class="ml-auto font-mono text-xs text-muted" role="status"
      >{text().f("mysekai.count", { count: list.total })}</span
    >
  </div>

  {#if data.filters}
    <div
      class="flex flex-col gap-2 border border-line bg-surf p-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4"
    >
      <label class="flex flex-wrap items-center gap-2 text-sm">
        <span class="text-xs font-bold text-muted">{text().t("mysekai.fixture.genre")}</span>
        <select
          class={selectClass}
          value={String(query.genre ?? "")}
          onchange={(event) => go({ genre: number(event.currentTarget.value), sub: null })}
        >
          <option value="">{text().t("mysekai.all")}</option>
          {#each genres as genre (genre.id)}
            <option value={String(genre.id)}>{genre.name}</option>
          {/each}
        </select>
      </label>
      {#if subGenres.length > 1}
        <label class="flex flex-wrap items-center gap-2 text-sm">
          <span class="text-xs font-bold text-muted">{text().t("mysekai.fixture.subGenre")}</span>
          <select
            class={selectClass}
            value={String(query.sub ?? "")}
            onchange={(event) => go({ sub: number(event.currentTarget.value) })}
          >
            <option value="">{text().t("mysekai.all")}</option>
            {#each subGenres as genre (genre.id)}
              <option value={String(genre.id)}>{genre.name}</option>
            {/each}
          </select>
        </label>
      {/if}
      <label class="flex flex-wrap items-center gap-2 text-sm">
        <span class="text-xs font-bold text-muted">{text().t("mysekai.fixture.tag")}</span>
        <select
          class={selectClass}
          value={String(query.tag ?? "")}
          onchange={(event) => go({ tag: number(event.currentTarget.value) })}
        >
          <option value="">{text().t("mysekai.all")}</option>
          {#each tagGroups as group (group.type)}
            <optgroup label={text().t(tagGroupKeys[group.type].labelKey)}>
              {#each group.tags as tag (tag.id)}
                <option value={String(tag.id)}>{tag.name}</option>
              {/each}
            </optgroup>
          {/each}
        </select>
      </label>
      {#if query.genre !== null || query.tag !== null}
        <button
          type="button"
          class="self-start text-sm font-bold text-hi hover:underline sm:self-center"
          onclick={() => go({ genre: null, sub: null, tag: null })}
          >{text().t("mysekai.clear")}</button
        >
      {/if}
    </div>
  {/if}

  <div data-results class="flex flex-col gap-3">
    {#if list.items.length === 0}
      <p class="border border-line bg-surf px-4 py-6 text-sm text-muted">
        {text().t("content.empty")}
      </p>
    {:else}
      <ul class={[FIXTURE_GRID, "gap-3"]}>
        {#each list.items as fixture (fixture.id)}
          <li>
            <LayerLink
              href={`/mysekai/fixture/${data.region}/${fixture.id}`}
              class="group flex flex-col gap-1 hover:text-hi"
            >
              <Thumb
                src={mysekaiAsset(mysekaiFixturePath(fixture))}
                alt=""
                fit="contain"
                class="aspect-square w-full border border-line bg-surf group-hover:border-hi"
              />
              <span class="line-clamp-2 text-xs font-bold">{fixture.name}</span>
            </LayerLink>
          </li>
        {/each}
      </ul>
    {/if}
    <ShowMore {list} />
  </div>
</div>
