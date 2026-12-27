<script lang="ts">
  // Only a plain tap on narrow screens opens a layer. All other clicks follow the link.
  import type { Snippet } from "svelte";
  import type { HTMLAnchorAttributes } from "svelte/elements";
  import { preloadData } from "$app/navigation";
  import { openHref } from "#lib/layers/controller.js";
  import { viewHref } from "#lib/prefs/view-url.js";

  let {
    href,
    children,
    class: className = "",
    ...rest
  }: { href: string; children: Snippet; class?: HTMLAnchorAttributes["class"] } & Omit<
    HTMLAnchorAttributes,
    "href" | "class"
  > = $props();

  const onclick = (event: MouseEvent): void => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (openHref(href)) event.preventDefault();
  };

  // The page and the phone layer use the same preload.
  const warm = (): void => {
    void preloadData(viewHref(href)).catch(() => {});
  };
</script>

<a
  {href}
  class={className}
  {onclick}
  onpointerenter={warm}
  onfocus={warm}
  data-sveltekit-preload-data="false"
  {...rest}>{@render children()}</a
>
