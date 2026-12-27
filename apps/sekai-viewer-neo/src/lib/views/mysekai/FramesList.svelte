<script lang="ts">
  import Empty from "#lib/components/content/Empty.svelte";
  import ListCount from "#lib/components/content/ListCount.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  // Library › Photo frames: MySekai's photo frames (about a dozen). A frame
  // opens the image viewer on it, stepping through every frame.
  import { mysekaiPhotoFramePath } from "@platform/sekai-domain";
  import { useText } from "#lib/i18n/context.js";
  import { openGallery } from "#lib/layers/controller.js";
  import type { GalleryViewItem } from "#lib/layers/gallery-state.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import Thumb from "../library/Thumb.svelte";
  import { LibraryViewMode } from "../library/library-view-mode.svelte.js";
  import LibraryViewSwitch from "../library/LibraryViewSwitch.svelte";
  import { mysekaiAsset } from "./mysekai-labels.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "frames" }> } = $props();
  const text = useText();
  const mode = new LibraryViewMode(() => data.cat);

  const src = (bundle: string | null): string | null => mysekaiAsset(mysekaiPhotoFramePath(bundle));
  const viewable = $derived(
    data.page.items.flatMap((frame): GalleryViewItem[] => {
      const url = src(frame.assetBundleName);
      return url ? [{ key: String(frame.id), label: frame.name, sources: [url] }] : [];
    })
  );
  const open = (id: number): void =>
    openGallery({
      title: text().t("mysekai.cat.frames"),
      items: viewable,
      index: Math.max(
        0,
        viewable.findIndex((item) => item.key === String(id))
      )
    });
</script>

<div class="flex min-w-0 flex-col gap-3">
  <div class="flex flex-wrap items-center gap-2">
    <LibraryViewSwitch {mode} />
    <ListCount>{text().f("mysekai.count", { count: data.page.total })}</ListCount>
  </div>
  {#if data.page.items.length === 0}
    <Empty>
      {text().t("content.empty")}
    </Empty>
  {:else}
    {#snippet frames(grid: boolean)}
      {#each data.page.items as frame (frame.id)}
        <li class="min-w-0">
          <button
            type="button"
            class={[
              "press group w-full text-left disabled:pointer-events-none",
              grid ? "flex flex-col gap-1" : rowClass("lg", true)
            ]}
            disabled={!src(frame.assetBundleName)}
            onclick={() => open(frame.id)}
          >
            <Thumb
              src={src(frame.assetBundleName)}
              alt=""
              fit="contain"
              class={grid
                ? "lanes aspect-4/3 w-full border border-line bg-surf group-hover:border-hi"
                : "lanes h-10 w-14"}
            />
            <span
              class={["min-w-0 wrap-anywhere", grid ? "flex flex-col gap-1 text-xs" : "text-sm"]}
            >
              <span class="line-clamp-2 font-bold group-hover:text-hi">{frame.name}</span>
              {#if frame.description}
                <span class={["line-clamp-2 text-muted", grid ? "text-[11px]" : "text-xs"]}
                  >{frame.description}</span
                >
              {/if}
            </span>
          </button>
        </li>
      {/each}
    {/snippet}
    {#if mode.current === "grid"}
      <ul class="grid grid-cols-[repeat(auto-fill,minmax(9rem,14rem))] gap-3" data-results>
        {@render frames(true)}
      </ul>
    {:else}
      <RowList data-results>{@render frames(false)}</RowList>
    {/if}
  {/if}
</div>
