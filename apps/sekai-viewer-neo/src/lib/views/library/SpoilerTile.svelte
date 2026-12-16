<script lang="ts">
  // An unreleased card or costume in a grid (settings › Spoilers): a blank tile with only its
  // release date.
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";

  let { at }: { at: number } = $props();
  const text = useText();
</script>

<span
  class="lanes flex aspect-square w-full flex-col items-center justify-center gap-0.5 border border-dashed border-line2 bg-surf p-1 text-center text-muted"
>
  <span class="text-[11px] font-bold">{text().t("spoilers.placeholder")}</span>
  <span class="font-mono text-[11px]">{formatDate(at, text().locale)}</span>
</span>
