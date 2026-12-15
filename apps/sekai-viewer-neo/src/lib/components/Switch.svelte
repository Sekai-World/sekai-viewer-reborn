<script lang="ts">
  // An on/off setting (WAI-ARIA switch): the whole row toggles it with a click, Enter or Space.
  import { hit } from "#lib/motion/hit.js";

  let {
    label,
    hint,
    checked,
    onchange
  }: { label: string; hint?: string; checked: boolean; onchange: (checked: boolean) => void } =
    $props();
</script>

<button
  type="button"
  role="switch"
  aria-checked={checked}
  class="press flex min-h-12 w-full items-center gap-3 bg-surf px-3 py-2 text-left hover:text-hi"
  use:hit
  onclick={() => onchange(!checked)}
>
  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
    <span class="text-sm font-bold">{label}</span>
    {#if hint}<span class="text-xs text-muted">{hint}</span>{/if}
  </span>
  <span
    class={[
      "chamfer relative h-6 w-11 shrink-0 border transition-colors duration-(--dur-quick)",
      checked ? "border-brand bg-brand" : "border-line2 bg-bg"
    ]}
    aria-hidden="true"
  >
    <span
      class={[
        "absolute top-0.5 left-0.5 size-4.5 transition-transform duration-(--dur-layer) ease-(--m-ease-spring)",
        checked ? "translate-x-5 bg-brand-fg" : "bg-muted"
      ]}
    ></span>
  </span>
</button>
