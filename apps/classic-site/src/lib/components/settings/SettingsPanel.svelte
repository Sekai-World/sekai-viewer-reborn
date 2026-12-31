<script lang="ts">
  import { page } from "$app/state";
  import { Accordion } from "@platform/ui-classic";
  import { onMount, untrack, type Snippet } from "svelte";

  let {
    id,
    title,
    summary: detail,
    children
  }: {
    id: "general" | "misc" | "reminders" | "llm";
    title: string;
    summary: string;
    children?: Snippet;
  } = $props();

  const key = $derived(`classic.settings.expanded.${id}`);
  let expanded = $state(untrack(() => id === "general"));
  let panel: HTMLDivElement;

  onMount(() => {
    try {
      const saved = localStorage.getItem(key);
      if (saved === "true" || saved === "false") expanded = saved === "true";
    } catch {
      /* Storage is optional. */
    }
  });

  // A deep link takes precedence for this visit without overwriting the user's preference.
  $effect(() => {
    if (page.url.hash !== `#${id}`) return;
    expanded = true;
    // Wait for the expanded content to create enough scrollable space below the heading.
    let active = true;
    const frame = requestAnimationFrame(async () => {
      const transitions = panel
        .getAnimations({ subtree: true })
        .filter((a) => a instanceof CSSTransition);
      await Promise.allSettled(transitions.map((a) => a.finished));
      if (active && expanded) panel.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  });

  function remember(open: boolean) {
    try {
      localStorage.setItem(key, String(open));
    } catch {
      /* Keep the panel usable even without storage. */
    }
  }
</script>

<div {id} bind:this={panel} class="mt-3 scroll-mt-20">
  <Accordion outlined headingLevel={2} bind:expanded onchange={remember}>
    {#snippet summary()}
      <span class="flex flex-col text-left">
        <span class="cv-page-header">{title}</span>
        {#if !expanded}<span class="cv-body2 cv-text-secondary">{detail}</span>{/if}
      </span>
    {/snippet}
    {@render children?.()}
  </Accordion>
</div>
