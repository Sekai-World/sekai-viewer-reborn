<script lang="ts">
  import { onMount, untrack, type Snippet } from "svelte";
  import chevronDown from "@iconify-icons/mdi/chevron-down";
  import { readStorage, writeStorage } from "#lib/prefs/prefs.js";
  import Icon from "./Icon.svelte";

  let {
    id,
    title,
    summary,
    desktop,
    notice,
    children
  }: {
    id: string;
    title: string;
    summary: string;
    desktop: boolean;
    notice?: Snippet;
    children?: Snippet;
  } = $props();
  const key = $derived(`neo_settings_section_${id}`);
  let expanded = $state(untrack(() => id === "region"));
  onMount(() => {
    const saved = readStorage(key);
    if (saved === "open" || saved === "closed") expanded = saved === "open";
  });
  function toggle() {
    expanded = !expanded;
    writeStorage(key, expanded ? "open" : "closed");
  }
</script>

<section
  id="settings-sec-{id}"
  data-settings-section
  class="flex scroll-mt-4 flex-col gap-2"
  aria-labelledby="settings-{id}"
>
  <h3
    id="settings-{id}"
    tabindex="-1"
    class="outline-none text-[15px] font-black"
    class:tick-heading={desktop}
  >
    {#if desktop}
      {title}
    {:else}
      <button
        type="button"
        class="flex min-h-12 w-full items-center gap-3 border-b border-line py-2 text-left"
        aria-controls="settings-body-{id}"
        aria-expanded={expanded}
        onclick={toggle}
      >
        <span class="min-w-0 flex-1">
          <span class="tick-heading">{title}</span>
          {#if !expanded && summary}<span
              class="block truncate pl-[15px] text-xs font-medium text-muted">{summary}</span
            >{/if}
        </span>
        <Icon icon={chevronDown} class={expanded ? "rotate-180 text-hi" : "text-muted"} />
      </button>
    {/if}
  </h3>
  {@render notice?.()}
  <div id="settings-body-{id}" class={desktop || expanded ? "contents" : "hidden"}>
    {@render children?.()}
  </div>
</section>
