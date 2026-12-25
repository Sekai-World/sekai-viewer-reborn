<script lang="ts">
  import Segmented from "#lib/components/Segmented.svelte";
  import { useText } from "#lib/i18n/context.js";
  import type { LibraryViewMode } from "./library-view-mode.svelte.js";

  let { mode }: { mode: LibraryViewMode } = $props();
  const text = useText();
  const labels = {
    grid: "library.view.grid",
    list: "library.view.list",
    table: "library.view.table"
  } as const;
</script>

{#if mode.options.length > 1}
  <div class="min-w-32 [&_button]:min-h-11">
    <Segmented
      label={text().t("library.view.label")}
      options={mode.options.map((value) => ({ value, label: text().t(labels[value]) }))}
      value={mode.current}
      onchange={mode.choose}
    />
  </div>
{/if}
