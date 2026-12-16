<script lang="ts">
  // Library › Photo frames: MySekai's photo frames (about a dozen) as a picture grid.
  import { mysekaiPhotoFramePath } from "@platform/sekai-domain";
  import { useText } from "#lib/i18n/context.js";
  import type { ExtraPageData } from "#lib/server/loaders/extra-library.js";
  import Thumb from "../library/Thumb.svelte";
  import { mysekaiAsset } from "./mysekai-labels.js";

  let { data }: { data: Extract<ExtraPageData, { cat: "frames" }> } = $props();
  const text = useText();
</script>

<div class="flex min-w-0 flex-col gap-3">
  <span class="self-end font-mono text-xs text-muted" role="status"
    >{text().f("mysekai.count", { count: data.page.total })}</span
  >
  {#if data.page.items.length === 0}
    <p class="border border-line bg-surf px-4 py-6 text-sm text-muted">
      {text().t("content.empty")}
    </p>
  {:else}
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(9rem,14rem))] gap-3" data-results>
      {#each data.page.items as frame (frame.id)}
        <li class="flex flex-col gap-1">
          <Thumb
            src={mysekaiAsset(mysekaiPhotoFramePath(frame.assetBundleName))}
            alt={frame.name}
            fit="contain"
            class="lanes aspect-4/3 w-full border border-line bg-surf"
          />
          <span class="line-clamp-2 text-xs font-bold">{frame.name}</span>
          {#if frame.description}
            <span class="line-clamp-2 text-[11px] text-muted">{frame.description}</span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>
