<script lang="ts">
  import { pageUrl } from "#lib/layers/controller.js";
  import magnify from "@iconify-icons/mdi/magnify";
  import Icon from "./Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { findNavEntry, navEntries } from "#lib/nav.js";
  import { requestSearchFocus } from "#lib/search-focus.js";

  const text = useText();
  const current = $derived(findNavEntry(pageUrl().pathname));

  // The search row folds away while the visitor scrolls down and returns on any scroll up. The
  // find page has its own field, so there the row stays folded.
  let scrolledAway = $state(false);
  const folded = $derived(scrolledAway || pageUrl().pathname === "/find");
  let lastY = 0;
  const onscroll = (): void => {
    const y = window.scrollY;
    if (y < 64) scrolledAway = false;
    else if (y > lastY + 6) scrolledAway = true;
    else if (y < lastY - 6) scrolledAway = false;
    lastY = y;
  };

  const search = (): void => requestSearchFocus();
</script>

<svelte:window {onscroll} />

<nav
  aria-label={text().t("nav.label")}
  class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg px-3 pt-2 pb-[max(env(safe-area-inset-bottom),12px)] lg:hidden"
>
  <div
    class="grid transition-[grid-template-rows,opacity] duration-(--dur-layer) ease-(--m-ease-out)"
    style:grid-template-rows={folded ? "0fr" : "1fr"}
    style:opacity={folded ? 0 : 1}
  >
    <div class="overflow-hidden">
      <a
        href="/find"
        class="press mb-2 flex min-h-12 items-center gap-2.5 border-2 border-brand bg-surf px-3.5 text-sm text-muted"
        tabindex={folded ? -1 : undefined}
        aria-hidden={folded ? "true" : undefined}
        onclick={search}
        use:hit
      >
        <Icon icon={magnify} size={18} class="text-hi" />
        <span class="flex-1">{text().t("search.placeholder")}</span>
      </a>
    </div>
  </div>
  <ul class="grid grid-cols-5 gap-1">
    {#each navEntries as entry (entry.id)}
      {@const active = current?.id === entry.id}
      <li>
        <a
          href={entry.href}
          aria-current={active ? "page" : undefined}
          use:hit
          class={[
            "chamfer press relative flex min-h-11 items-center justify-center px-0.5 text-xs font-black",
            active ? "text-brand-fg" : "bg-surf text-fg"
          ]}
        >
          {#if active}
            <span
              class="chamfer absolute inset-0 bg-brand [view-transition-name:dock-pill]"
              aria-hidden="true"
            ></span>
          {/if}
          <span
            class={["relative", active && "pop-in"]}
            style:view-transition-name={active ? `dock-label-${entry.id}` : undefined}
            >{text().t(entry.labelKey)}</span
          >
        </a>
      </li>
    {/each}
  </ul>
</nav>
