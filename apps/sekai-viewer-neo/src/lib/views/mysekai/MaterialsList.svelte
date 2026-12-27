<script lang="ts">
  import ListCount from "#lib/components/content/ListCount.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  import {
    mysekaiMaterialPath,
    mysekaiMaterialTab,
    mysekaiMaterialTabs,
    type MysekaiMaterial
  } from "@platform/sekai-domain";
  import RowList from "#lib/components/content/RowList.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  import Chip from "#lib/components/content/Chip.svelte";
  import { ICON_GRID } from "#lib/components/content/thumb-grid.js";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { navigate } from "#lib/navigate.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import LayerLink from "../LayerLink.svelte";
  import { LibraryViewMode } from "../library/library-view-mode.svelte.js";
  import LibraryViewSwitch from "../library/LibraryViewSwitch.svelte";
  import Thumb from "../library/Thumb.svelte";
  import { extraHref, parseExtraQuery, type MaterialQuery } from "../extra/extra-query.js";
  import { materialTabLabels, mysekaiAsset, stars } from "./mysekai-labels.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "materials" }> } = $props();
  const text = useText();
  const mode = new LibraryViewMode(() => data.cat);

  const pending = $derived(pendingUrl("/library"));
  const query = $derived(
    pending?.searchParams.get("cat") === "materials"
      ? (parseExtraQuery("materials", pending.searchParams) as MaterialQuery)
      : data.query
  );
  const go = (change: Partial<MaterialQuery>): void =>
    navigate(extraHref({ ...query, ...change }), { replace: true, reset: false });
</script>

{#snippet thumbnail(material: MysekaiMaterial, grid = false)}
  <Thumb
    src={mysekaiAsset(mysekaiMaterialPath(material.iconBundle))}
    alt=""
    fit="contain"
    class={grid
      ? "aspect-square w-full border border-line bg-surf group-hover:border-hi"
      : "size-10"}
  />
{/snippet}

{#snippet rarity(value: number | null)}
  {#if value !== null}
    <span class="font-mono text-xs whitespace-nowrap text-muted"
      ><span aria-hidden="true">{stars(value)}</span><span class="sr-only"
        >{text().f("mysekai.rarity", { rarity: formatNumber(value, text().locale) })}</span
      ></span
    >
  {/if}
{/snippet}

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-1.5">
    <LibraryViewSwitch {mode} />
    <div
      class="flex flex-wrap gap-1.5 [&_button]:min-h-10 [&_button]:min-w-11 [&_button]:justify-center"
      role="group"
      aria-label={text().t("mysekai.material.type")}
    >
      <Chip pressed={query.tab === null} onclick={() => go({ tab: null })}
        >{text().t("mysekai.all")}</Chip
      >
      {#each mysekaiMaterialTabs as tab (tab)}
        <Chip
          pressed={query.tab === tab}
          onclick={() => go({ tab: query.tab === tab ? null : tab })}
          >{text().t(materialTabLabels[tab].labelKey)}</Chip
        >
      {/each}
    </div>
    <ListCount>{text().f("mysekai.count", { count: data.page.total })}</ListCount>
  </div>

  <div data-results>
    {#if data.page.items.length === 0}
      <Empty>
        {text().t("content.empty")}
      </Empty>
    {:else}
      {#if !mode.mounted || mode.current === "grid"}
        <ul class={[ICON_GRID, "gap-3", !mode.mounted && "lg:hidden"]}>
          {#each data.page.items as material (material.id)}
            <li>
              <LayerLink
                href={`/mysekai/material/${data.region}/${material.id}`}
                class="group flex flex-col gap-1 hover:text-hi"
              >
                {@render thumbnail(material, true)}
                <span class="line-clamp-2 text-xs font-bold">{material.name}</span>
                {@render rarity(material.rarity)}
              </LayerLink>
            </li>
          {/each}
        </ul>
      {:else if mode.current === "list"}
        <RowList>
          {#each data.page.items as material (material.id)}
            <li>
              <LayerLink
                href={`/mysekai/material/${data.region}/${material.id}`}
                class={rowClass("lg", true)}
              >
                {@render thumbnail(material)}
                <span class="min-w-0 flex-1 text-sm font-bold wrap-anywhere">{material.name}</span>
                {@render rarity(material.rarity)}
              </LayerLink>
            </li>
          {/each}
        </RowList>
      {/if}
      {#if !mode.mounted || mode.current === "table"}
        <div class={["border border-line bg-surf", !mode.mounted && "hidden lg:block"]}>
          <table class="w-full border-collapse text-left text-sm">
            <thead class="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" class="px-3 py-2">{text().t("library.col.name")}</th>
                <th scope="col" class="px-3 py-2">{text().t("mysekai.material.type")}</th>
                <th scope="col" class="px-3 py-2">{text().t("library.col.rarity")}</th>
              </tr>
            </thead>
            <tbody>
              {#each data.page.items as material (material.id)}
                <tr class="relative border-b border-line last:border-b-0 hover:bg-bg">
                  <td class="px-3 py-2"
                    ><LayerLink
                      class="flex items-center gap-3 font-bold wrap-anywhere after:absolute after:inset-0 hover:text-hi"
                      href={`/mysekai/material/${data.region}/${material.id}`}
                    >
                      {@render thumbnail(material)}{material.name}
                    </LayerLink></td
                  >
                  <td class="px-3 py-2"
                    >{text().t(
                      materialTabLabels[mysekaiMaterialTab(material.materialType)].labelKey
                    )}</td
                  >
                  <td class="px-3 py-2">{@render rarity(material.rarity)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    {/if}
  </div>
</div>
