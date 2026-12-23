<script lang="ts">
  import chevronDown from "@iconify-icons/mdi/chevron-down";
  import Icon from "./Icon.svelte";
  import { pageUrl } from "#lib/layers/controller.js";
  import Kbd from "./Kbd.svelte";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { findNavEntry, navEntries } from "#lib/nav.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import { libraryGroups } from "#lib/views/library/library-tabs.js";
  import { libraryMemory, restoreLibraryMemory } from "#lib/views/library/library-memory.svelte.js";
  import {
    rememberVisit,
    rememberedTabHref,
    tabOfParams
  } from "#lib/views/library/library-memory.js";

  let { pendingPath }: { pendingPath?: string } = $props();
  const text = useText();
  const current = $derived(findNavEntry(pendingPath ?? pageUrl().pathname));
  // Override the default until the active entry changes, not on every filter choice.
  let expanded = $derived(current?.id === "library");
  const categoriesId = $props.id();
  const params = $derived(
    current?.id === "library" ? (pendingUrl("/library") ?? pageUrl()).searchParams : null
  );
  const tab = $derived(params ? tabOfParams(params) : null);
  const memory = $derived(params ? rememberVisit(libraryMemory(), params) : libraryMemory());

  let entries = $state<HTMLUListElement>();
  let entriesHeight = $state(0);
  let categories = $state<HTMLElement>();
  let listHeight = $state(0);
  // Follow the active row in whichever list scrolls, leaving the page alone.
  $effect(() => {
    if (!entries || !entriesHeight || !categories || !listHeight || !tab) return;
    const active = categories.querySelector('[aria-current="page"]');
    if (!active) return;
    const row = active.getBoundingClientRect();
    const scroller = entries.scrollHeight > entriesHeight ? entries : categories;
    const list = scroller.getBoundingClientRect();
    if (row.top < list.top) scroller.scrollTop += row.top - list.top;
    else if (row.bottom > list.bottom) scroller.scrollTop += row.bottom - list.bottom;
  });
</script>

<nav
  aria-label={text().t("nav.label")}
  class="hidden w-(--shell-left) shrink-0 border-r border-line px-4 py-6 lg:block"
>
  <ul
    bind:this={entries}
    bind:clientHeight={entriesHeight}
    class="entries sticky top-[calc(var(--shell-top)+24px)] flex flex-col gap-1 overflow-y-auto scrollbar-thin"
  >
    {#each navEntries as entry, index (entry.id)}
      {@const active = current?.id === entry.id}
      {@const library = entry.id === "library"}
      <li class={library ? "flex min-h-0 flex-col" : "shrink-0"}>
        <div class="flex shrink-0 items-center">
          <a
            href={entry.href}
            aria-current={active ? "page" : undefined}
            use:hit
            class={[
              "group chamfer press relative flex min-h-11 min-w-0 flex-1 items-center pl-4 font-bold",
              library ? "pr-1" : "pr-4",
              active ? "text-brand-fg" : "text-fg hover:bg-(--lane) hover:text-hi"
            ]}
          >
            {#if active}
              <span
                class="chamfer absolute inset-0 bg-brand [view-transition-name:nav-pill]"
                aria-hidden="true"
              ></span>
            {/if}
            <span
              class={["relative min-w-0", active && "pop-in font-black"]}
              style:view-transition-name={active ? `nav-label-${entry.id}` : undefined}
              >{text().t(entry.labelKey)}</span
            >
            {#if prefs.current.shortcuts}
              <span
                class="relative ml-auto opacity-0 transition-opacity duration-(--dur-quick) group-hover:opacity-100 group-focus-visible:opacity-100 touch:hidden!"
              >
                <Kbd keys={[String(index + 1)]} tone="soft" />
              </span>
            {/if}
          </a>
          {#if library}
            <button
              type="button"
              class="chamfer press grid size-11 shrink-0 place-items-center text-muted hover:bg-(--lane) hover:text-hi"
              aria-label={text().t("library.categories")}
              aria-expanded={expanded}
              aria-controls={expanded ? categoriesId : undefined}
              onclick={() => {
                if (!expanded && !active) restoreLibraryMemory();
                expanded = !expanded;
              }}
            >
              <Icon icon={chevronDown} class={expanded ? "rotate-180" : ""} />
            </button>
          {/if}
        </div>
        {#if library && expanded}
          <nav
            id={categoriesId}
            aria-label={text().t("library.categories")}
            bind:this={categories}
            bind:clientHeight={listHeight}
            class="my-1 ml-3 min-h-0 overflow-y-auto overscroll-contain border-l border-line2 pl-1 scrollbar-thin"
          >
            {#each libraryGroups as group (group.labelKey)}
              {#if group.labelKey}
                <h2 class="px-3 pt-3 pb-1 text-xs font-bold text-muted">
                  {text().t(group.labelKey)}
                </h2>
              {/if}
              <ul>
                {#each group.items as item (item.tab)}
                  <li>
                    <a
                      href={rememberedTabHref(item.tab, memory)}
                      aria-current={item.tab === tab ? "page" : undefined}
                      class={[
                        "chamfer press flex min-h-10 items-center px-3 text-sm font-bold",
                        item.tab === tab ? "bg-(--lane) text-hi" : "hover:bg-(--lane) hover:text-hi"
                      ]}>{text().t(item.labelKey)}</a
                    >
                  </li>
                {/each}
              </ul>
            {/each}
          </nav>
        {/if}
      </li>
    {/each}
  </ul>
</nav>

<style>
  .entries {
    container-type: size;
    height: calc(100dvh - var(--shell-top) - 3rem);
  }
  /* The desktop player stacks two 44 px controls with padding at the foot of the sidebar. */
  :global(:root[data-player]) .entries {
    height: calc(100dvh - var(--shell-top) - 3rem - 7.5rem);
  }
  /* Below four entries, their gaps and margins, and two category rows, scroll as one list. */
  @container (height < 17.25rem) {
    .entries > li {
      flex-shrink: 0;
    }
    .entries nav {
      overflow-y: visible;
    }
  }
</style>
