<script lang="ts">
  // An unreleased card, song or event in a list (settings › Spoilers): only its release date, no
  // art, no name. The thumbnail keeps the row's shape.
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";

  let { at, thumb = "square" }: { at: number; thumb?: "square" | "wide" } = $props();
  const text = useText();
</script>

<div class="flex min-h-16 items-center gap-3 bg-surf py-2 pr-3 pl-4 text-muted">
  <span
    class={[
      "lanes shrink-0 border border-dashed border-line2",
      thumb === "wide" ? "aspect-2/1 w-24" : "size-12"
    ]}
    aria-hidden="true"
  ></span>
  <span class="min-w-0 flex-1 truncate text-sm font-bold">{text().t("spoilers.placeholder")}</span>
  <span class="shrink-0 font-mono text-xs"
    >{text().f("spoilers.placeholder.date", { date: formatDate(at, text().locale) })}</span
  >
</div>
