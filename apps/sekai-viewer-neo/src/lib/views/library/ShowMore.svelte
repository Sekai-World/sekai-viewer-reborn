<script lang="ts">
  // "Show more" under a paged list, with how many of the total are shown.
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import type { MoreList } from "./more-list.svelte.js";

  let {
    list
  }: {
    list: Pick<MoreList<unknown>, "items" | "hasNext" | "loading" | "failed" | "total" | "more">;
  } = $props();
  const text = useText();
</script>

{#if list.hasNext || list.failed}
  <div class="flex flex-col items-center gap-1 py-2">
    <button
      type="button"
      class="chamfer press min-h-11 bg-surf px-5 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi disabled:opacity-60"
      disabled={list.loading}
      aria-busy={list.loading}
      use:hit
      onclick={() => void list.more()}
    >
      {text().t("content.loadMore")}
      <span class="ml-1 font-mono text-xs text-muted"
        >{formatNumber(list.items.length, text().locale)} / {formatNumber(
          list.total,
          text().locale
        )}</span
      >
    </button>
    {#if list.failed}
      <p class="text-xs text-muted" role="status">{text().t("library.loadFailed")}</p>
    {/if}
  </div>
{/if}
