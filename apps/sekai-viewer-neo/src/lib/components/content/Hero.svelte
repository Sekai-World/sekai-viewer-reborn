<script lang="ts">
  // The playfield hero: lanes, a judgment line and a tint of `color`.
  import type { Snippet } from "svelte";

  let {
    color,
    children,
    class: className = ""
  }: { color?: string; children: Snippet; class?: string } = $props();
</script>

<div
  class={["lanes relative overflow-hidden border border-line bg-surf", className]}
  style:background-color={color ? `color-mix(in srgb, ${color} 16%, var(--surf))` : undefined}
>
  <span class="absolute inset-x-0 bottom-6 h-px bg-hi/50" aria-hidden="true"></span>
  <div class="relative">{@render children()}</div>
</div>
