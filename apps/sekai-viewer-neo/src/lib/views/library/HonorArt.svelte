<script lang="ts">
  import QueuedImage from "#lib/components/content/QueuedImage.svelte";
  import { assets } from "#lib/data/assets.js";
  import type { HonorRow } from "#lib/server/loaders/collections.js";

  let { honor, width }: { honor: HonorRow; width: string } = $props();
  const fallback = $derived(
    honor.assetBundleName && honor.honorType !== "event"
      ? assets.url("jp", `honor/${honor.assetBundleName}/degree_main.webp`)
      : null
  );
  let src = $derived(honor.picture ?? fallback);
</script>

{#if src}
  <span class="relative block aspect-19/4 shrink-0 {width}">
    <QueuedImage
      {src}
      alt=""
      class="absolute inset-0 size-full object-contain"
      onerror={() => (src = src === fallback ? null : fallback)}
    />
  </span>
{/if}
