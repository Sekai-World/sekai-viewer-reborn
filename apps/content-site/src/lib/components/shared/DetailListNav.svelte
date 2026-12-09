<script lang="ts">
  import type { DetailListNav } from "#lib/detail-list-nav.svelte.js";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import ListToolbarButton from "./ListToolbarButton.svelte";

  let {
    nav,
    locale,
    translate
  }: {
    nav: DetailListNav;
    locale: string;
    translate: (key: string, fallback?: string) => string;
  } = $props();

  const tf = $derived(createI18nFormatter(locale, translate));
  const label = (key: string, title: string | undefined): string =>
    tf(key, { hasTitle: title ? "yes" : "no", title: title ?? "" });
  const previousLabel = $derived(label("listNavPrevious", nav.previous?.title));
  const nextLabel = $derived(label("listNavNext", nav.next?.title));

  let group = $state<HTMLDivElement | null>(null);
  // A step can replace the header holding the focused button (the loading header gives way
  // to the loaded one); the new button takes focus back unless the user moved it elsewhere.
  $effect(() => {
    const direction = nav.refocus;
    if (!group || !direction) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const button = group.querySelectorAll("button")[direction === "previous" ? 0 : 1];
    button?.focus({ preventScroll: true });
  });
</script>

<!-- Previous/next through the list this page was opened from; absent without one. -->
{#if nav.available}
  <div class="join" bind:this={group}>
    <ListToolbarButton
      icon="mdi:chevron-left"
      iconClass="rtl:-scale-x-100"
      label={previousLabel}
      inactive={!nav.previous || nav.loading}
      class="join-item btn-outline border-primary text-primary"
      onclick={() => void nav.go("previous")}
    />
    <ListToolbarButton
      icon="mdi:chevron-right"
      iconClass="rtl:-scale-x-100"
      label={nextLabel}
      inactive={!nav.hasNext || nav.loading}
      busy={nav.loading}
      class="join-item btn-outline border-primary text-primary"
      onclick={() => void nav.go("next")}
    />
  </div>
{/if}
