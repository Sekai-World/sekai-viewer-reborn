<script lang="ts">
  import { pageUrl } from "#lib/layers/controller.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { pendingUrl } from "#lib/pending-url.svelte.js";
  import { navigation, navLabel } from "#lib/prefs/layout.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import NavMore from "./NavMore.svelte";

  let { pendingPath }: { pendingPath?: string } = $props();
  const text = useText();
  const pathname = $derived(pendingPath ?? pageUrl().pathname);
  const target = $derived(pendingUrl(pathname) ?? pageUrl());
  const nav = $derived(navigation(prefs.current.layout.dock, pathname, target.searchParams));
</script>

<nav
  aria-label={text().t("nav.label")}
  class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg [view-transition-name:dock] px-3 pt-2 pb-[max(env(safe-area-inset-bottom),12px)] lg:hidden"
>
  <ul class="grid auto-cols-fr grid-flow-col gap-1">
    {#each nav.entries as entry, index (entry.id)}
      {@const active = nav.active === entry.id}
      {@const label = navLabel(entry, text(), true)}
      {@const name = navLabel(entry, text())}
      {@const fullName = label !== name || entry.id.includes(":") ? name : undefined}
      <li>
        <a
          href={entry.href}
          aria-label={fullName}
          title={fullName}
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
            class={["relative truncate", active && "pop-in"]}
            style:view-transition-name={active ? `dock-label-${index}` : undefined}>{label}</span
          >
        </a>
      </li>
    {/each}
    {#if nav.more.length}
      <li><NavMore dock items={nav.more} active={nav.active} /></li>
    {/if}
  </ul>
</nav>
