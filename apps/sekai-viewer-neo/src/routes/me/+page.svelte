<script lang="ts">
  import cogOutline from "@iconify-icons/mdi/cog-outline";
  import keyboardIcon from "@iconify-icons/mdi/keyboard-outline";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import Icon from "#lib/components/Icon.svelte";
  import NoteLanes from "#lib/components/NoteLanes.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.svelte.js";
  import { hit } from "#lib/motion/hit.js";

  const text = useText();
</script>

<svelte:head><title>{text().f("page.title", { page: text().t("nav.me") })}</title></svelte:head>

<div data-reveal class="flex flex-col gap-4 px-4 pt-4 lg:max-w-2xl lg:px-8 lg:pt-8">
  <h1 class="sr-only">{text().t("nav.me")}</h1>
  <NoteLanes class="flex min-h-40 flex-col justify-end border border-dashed border-line2">
    <p class="relative p-5 text-sm text-muted">{text().t("page.notBuilt")}</p>
  </NoteLanes>
  <ul class="flex flex-col gap-px border border-line bg-line">
    <li>
      <button
        type="button"
        class="press flex min-h-14 w-full items-center gap-3 bg-surf px-3 text-left hover:text-hi"
        use:hit
        onclick={() => openLayer("settings")}
      >
        <Icon icon={cogOutline} class="text-hi" />
        <span class="flex-1 text-sm font-bold">{text().t("settings.title")}</span>
        <Icon icon={chevronRight} class="text-muted" />
      </button>
    </li>
    <li class="hidden lg:block">
      <button
        type="button"
        class="press flex min-h-14 w-full items-center gap-3 bg-surf px-3 text-left hover:text-hi"
        use:hit
        onclick={() => openLayer("shortcuts")}
      >
        <Icon icon={keyboardIcon} class="text-hi" />
        <span class="flex-1 text-sm font-bold">{text().t("shortcuts.title")}</span>
        <kbd class="border border-line2 px-1.5 font-mono text-xs text-muted">?</kbd>
      </button>
    </li>
  </ul>
</div>
