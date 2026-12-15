<script lang="ts">
  // A chamfered toggle or action chip (DESIGN.md › Shape: tappable with state).
  import type { Snippet } from "svelte";
  import { hit } from "#lib/motion/hit.js";

  let {
    pressed,
    onclick,
    children,
    label,
    dot,
    disabled = false,
    class: className = ""
  }: {
    /** On/off state; leave undefined for a plain action. */
    pressed?: boolean;
    onclick?: (event: MouseEvent) => void;
    children: Snippet;
    label?: string;
    /** A color dot before the text (attributes, units). */
    dot?: string;
    disabled?: boolean;
    class?: string;
  } = $props();
</script>

<button
  type="button"
  class={[
    "chamfer press inline-flex min-h-9 shrink-0 items-center gap-1.5 px-3 text-sm font-bold whitespace-nowrap",
    pressed
      ? "bg-brand text-brand-fg"
      : "bg-surf text-fg ring-1 ring-line2 ring-inset hover:text-hi",
    disabled && "pointer-events-none opacity-45",
    className
  ]}
  aria-pressed={pressed}
  aria-label={label}
  {disabled}
  use:hit
  {onclick}
>
  {#if dot}<span class="size-2.5 rounded-full" style:background={dot} aria-hidden="true"
    ></span>{/if}
  {@render children()}
</button>
