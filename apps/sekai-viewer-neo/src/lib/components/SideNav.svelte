<script lang="ts">
  import chevronDown from "@iconify-icons/mdi/chevron-down";
  import Icon from "./Icon.svelte";
  import { pageUrl } from "#lib/layers/controller.js";
  import Kbd from "./Kbd.svelte";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { findNavEntry } from "#lib/nav.js";
  import { navigation, navLabel } from "#lib/prefs/layout.js";
  import NavMore from "./NavMore.svelte";
  import { sidebarDetail } from "./sidebar-detail.js";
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
  const pathname = $derived(pendingPath ?? pageUrl().pathname);
  const detail = $derived(sidebarDetail(pathname));
  const detailTab = $derived(detail === "characters" ? null : detail);
  const targetParams = $derived.by(() => {
    const target = pendingUrl(pathname) ?? pageUrl();
    return target.pathname === pathname ? target.searchParams : new URLSearchParams();
  });
  // Only the owning destination participates in shortcut matching on a detail page.
  const nav = $derived.by(() => {
    const ids = prefs.current.layout.sidebar;
    if (detail === "characters") return navigation(ids, "/characters", new URLSearchParams());
    if (detailTab) return navigation(ids, "/library", new URLSearchParams({ cat: detailTab }));
    return navigation(ids, pathname, targetParams);
  });
  // A new path resets a manual toggle even between details of the same category.
  let expanded = $derived(findNavEntry(pathname)?.id === "library" || detailTab !== null);
  const categoriesId = $props.id();
  const params = $derived(
    !detail && findNavEntry(pathname)?.id === "library" ? targetParams : null
  );
  const tab = $derived(params ? tabOfParams(params) : detailTab);
  const memory = $derived(params ? rememberVisit(libraryMemory(), params) : libraryMemory());
  $effect(() => {
    if (detail) restoreLibraryMemory();
  });

  let entries = $state<HTMLUListElement>();
  let entriesHeight = $state(0);
  let buttonHeight = $state(0);
  // Each 2.75rem button takes 3rem with its gap. Reserve two category rows and margins.
  const rowCount = $derived(nav.entries.length + Number(nav.more.length > 0));
  const scrollTogether = $derived(entriesHeight < ((rowCount * 3 + 5.25) * buttonHeight) / 2.75);
  let categories = $state<HTMLElement>();
  let listHeight = $state(0);
  // Follow the active row in whichever list scrolls, leaving the page alone.
  $effect(() => {
    void pathname;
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
    {#each nav.entries as entry, index (entry.id)}
      {@const active = nav.active === entry.id}
      {@const name = navLabel(entry, text())}
      {@const library = entry.id === "library"}
      <li class={[library && "flex min-h-0 flex-col", (!library || scrollTogether) && "shrink-0"]}>
        <div class="flex shrink-0 items-center">
          <a
            href={entry.href}
            title={entry.id.includes(":") ? name : undefined}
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
              class={["relative min-w-0 truncate", active && "pop-in font-black"]}
              style:view-transition-name={active ? `nav-label-${index}` : undefined}>{name}</span
            >
            {#if prefs.current.shortcuts && entry.shortcut}
              <span
                class={[
                  "relative ml-auto opacity-0 transition-opacity duration-(--dur-quick) group-hover:opacity-100 group-focus-visible:opacity-100 touch:hidden!",
                  !active && "text-fg"
                ]}
              >
                <Kbd keys={[entry.shortcut]} tone="inherit" />
              </span>
            {/if}
          </a>
          {#if library}
            <button
              bind:clientHeight={buttonHeight}
              type="button"
              class="chamfer press grid size-11 shrink-0 place-items-center text-muted hover:bg-(--lane) hover:text-hi"
              aria-label={text().t("library.categories")}
              aria-expanded={expanded}
              aria-controls={expanded ? categoriesId : undefined}
              onclick={() => {
                if (!expanded && !params) restoreLibraryMemory();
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
            class={[
              "my-1 ml-3 min-h-0 border-l border-line2 pl-1 scrollbar-thin",
              !scrollTogether && "overflow-y-auto overscroll-contain"
            ]}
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
    {#if nav.more.length}
      <li class="shrink-0"><NavMore items={nav.more} active={nav.active} /></li>
    {/if}
  </ul>
</nav>

<style>
  .entries {
    height: calc(100dvh - var(--shell-top) - 3rem);
  }
  /* The desktop player stacks two 44 px controls with padding at the foot of the sidebar. */
  :global(:root[data-player]) .entries {
    height: calc(100dvh - var(--shell-top) - 3rem - 7.5rem);
  }
</style>
