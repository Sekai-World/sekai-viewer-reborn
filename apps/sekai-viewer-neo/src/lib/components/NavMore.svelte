<script lang="ts">
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import type { NavItem } from "#lib/prefs/layout.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import Kbd from "./Kbd.svelte";

  let {
    items,
    active,
    dock = false
  }: {
    items: readonly NavItem[];
    active: string | undefined;
    dock?: boolean;
  } = $props();
  const text = useText();
  const id = $props.id();
  const selected = $derived(items.some((item) => item.id === active));
  let trigger: HTMLButtonElement;
  let panel: HTMLDivElement;

  function positionPanel() {
    if (!panel?.matches(":popover-open")) return;
    // The top layer can outlive the navigation hidden at the desktop breakpoint.
    if (!trigger.getClientRects().length) {
      panel.hidePopover();
      return;
    }
    if (dock) return;
    const top = Math.min(
      trigger.getBoundingClientRect().top,
      window.innerHeight - panel.offsetHeight - 8
    );
    panel.style.top = `max(var(--shell-top), ${top}px)`;
  }

  // Let the browser dismiss the popover before page shortcuts can consume Escape.
  function onkeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && panel.matches(":popover-open")) event.stopPropagation();
  }
</script>

<svelte:document onkeydowncapture={onkeydown} />
<svelte:window onresize={positionPanel} />

<button
  bind:this={trigger}
  type="button"
  popovertarget={id}
  aria-current={selected ? "true" : undefined}
  use:hit
  class={[
    "chamfer press relative flex min-h-11 w-full items-center",
    dock ? "justify-center px-0.5 text-xs font-black" : "px-4 font-bold",
    selected
      ? "font-black text-brand-fg"
      : dock
        ? "bg-surf text-fg"
        : "text-fg hover:bg-(--lane) hover:text-hi"
  ]}
>
  {#if selected}
    <span
      class="chamfer absolute inset-0 bg-brand"
      style:view-transition-name={dock ? "dock-pill" : "nav-pill"}
      aria-hidden="true"
    ></span>
  {/if}
  <span class={["relative truncate", selected && "pop-in"]}>{text().t("layout.more")}</span>
</button>
<div
  {id}
  bind:this={panel}
  popover="auto"
  onbeforetoggle={(event) => {
    // Measure the visible panel before paint, for pointer and keyboard activation alike.
    if (event.newState === "open") requestAnimationFrame(positionPanel);
  }}
  class={[
    "fixed inset-auto m-0 w-52 overflow-y-auto overscroll-contain border border-line2 bg-surf p-1 text-fg",
    dock ? "phone" : "desktop"
  ]}
>
  {#each items as item (item.id)}
    <a
      href={item.href}
      aria-current={item.id === active ? "page" : undefined}
      onclick={() => panel.hidePopover()}
      use:hit
      class={[
        "chamfer press flex min-h-11 items-center justify-between gap-2 px-3 font-bold wrap-anywhere",
        item.id === active ? "bg-brand text-brand-fg" : "hover:bg-(--lane) hover:text-hi"
      ]}
    >
      {text().t(item.labelKey)}
      {#if !dock && prefs.current.shortcuts && item.shortcut}
        <span class="touch:hidden"><Kbd keys={[item.shortcut]} tone="inherit" /></span>
      {/if}
    </a>
  {/each}
</div>

<style>
  .phone {
    right: 0.75rem;
    bottom: var(--dock-height);
    max-height: calc(100dvh - var(--dock-height) - env(safe-area-inset-top) - 0.5rem);
  }
  .desktop {
    left: var(--shell-left);
    top: var(--shell-top);
    max-height: calc(100dvh - var(--shell-top) - 0.5rem);
  }
</style>
