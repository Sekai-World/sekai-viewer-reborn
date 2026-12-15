<script lang="ts">
  // A dense list row that opens its content as a layer: an image, a title, a meta line and a
  // value on the right (a date, a level).
  import type { Snippet } from "svelte";
  import LayerLink from "../LayerLink.svelte";

  let {
    href,
    title,
    meta,
    value,
    tick,
    thumb,
    badge
  }: {
    href: string;
    title: string;
    meta?: string;
    value?: string;
    /** A unit or character color, drawn as a 6 px tick. */
    tick?: string | null;
    thumb?: Snippet;
    badge?: Snippet;
  } = $props();
</script>

<LayerLink
  {href}
  class="relative flex min-h-16 items-center gap-3 bg-surf py-2 pr-3 pl-4 hover:text-hi"
>
  {#if tick}<span class="absolute inset-y-2 left-0 w-1.5" style:background={tick} aria-hidden="true"
    ></span>{/if}
  {#if thumb}{@render thumb()}{/if}
  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
    <span class="flex min-w-0 items-center gap-2">
      <span class="truncate font-bold">{title}</span>
      {#if badge}{@render badge()}{/if}
    </span>
    {#if meta}<span class="truncate text-xs text-muted">{meta}</span>{/if}
  </span>
  {#if value}<span class="shrink-0 font-mono text-xs text-muted">{value}</span>{/if}
</LayerLink>
