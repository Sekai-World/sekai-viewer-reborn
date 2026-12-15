<script lang="ts">
  import { navigate } from "#lib/navigate.js";
  import magnify from "@iconify-icons/mdi/magnify";
  import cogOutline from "@iconify-icons/mdi/cog-outline";
  import { page } from "$app/state";
  import Icon from "./Icon.svelte";
  import Wordmark from "./Wordmark.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";

  let { searchInput = $bindable() }: { searchInput?: HTMLInputElement } = $props();

  const text = useText();
  const onFind = $derived(page.url.pathname === "/find");
  let query = $state("");
  let focused = $state(false);

  // On the find page the field shows (and edits) the page's query.
  $effect(() => {
    if (onFind) query = page.url.searchParams.get("q") ?? "";
  });

  const submit = (event: SubmitEvent): void => {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/find?q=${encodeURIComponent(q)}` : "/find", { reset: false });
  };

  // Typing on the find page updates its results in place (no new history entry per key).
  const oninput = (): void => {
    if (!onFind) return;
    const q = query.trim();
    navigate(q ? `/find?q=${encodeURIComponent(q)}` : "/find", { replace: true, reset: false });
  };

  const regionLabel = $derived(
    text().f("header.region", { region: prefs.current.region.toUpperCase() })
  );
</script>

<header
  class="hidden min-h-(--shell-top) items-center gap-6 bg-brand px-6 text-brand-fg lg:sticky lg:top-0 lg:z-30 lg:flex"
>
  <a href="/" class="w-44 shrink-0" aria-label={text().t("header.home")}><Wordmark size="lg" /></a>
  <form role="search" action="/find" class="max-w-160 min-w-0 flex-1" onsubmit={submit}>
    <label
      class="group/search relative flex min-h-12 items-center gap-2 bg-surf px-3 text-fg outline-hi focus-within:outline-2 focus-within:outline-offset-2"
    >
      <span
        class="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-hi transition-transform duration-(--dur-layer) ease-(--m-ease-out) group-focus-within/search:scale-x-100"
        aria-hidden="true"
      ></span>
      <Icon icon={magnify} size={18} class="shrink-0 text-hi" />
      <span class="sr-only">{text().t("search.label")}</span>
      <input
        bind:this={searchInput}
        bind:value={query}
        name="q"
        type="search"
        autocomplete="off"
        enterkeyhint="search"
        class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
        placeholder={text().t("search.placeholder")}
        onfocus={() => (focused = true)}
        onblur={() => (focused = false)}
        {oninput}
      />
      <kbd
        class={[
          "border border-line2 px-2 font-mono text-xs text-muted transition-[opacity,transform] duration-(--dur-quick) ease-(--m-ease-spring)",
          (focused || query) && "scale-50 -rotate-12 opacity-0"
        ]}
        aria-hidden="true">/</kbd
      >
    </label>
  </form>
  <div class="ml-auto flex items-center gap-2">
    <button
      type="button"
      class="press min-h-9 border border-white/60 px-2.5 font-mono text-xs hover:bg-white/10"
      aria-label={text().f("header.regionOpensSettings", {
        region: prefs.current.region.toUpperCase()
      })}
      use:hit={"light"}
      onclick={() => openLayer("settings")}>{regionLabel}</button
    >
    <button
      type="button"
      class="press flex size-11 items-center justify-center hover:bg-white/10"
      aria-label={text().t("settings.title")}
      title={`${text().t("settings.title")} (,)`}
      use:hit={"light"}
      onclick={() => openLayer("settings")}
    >
      <Icon icon={cogOutline} size={22} />
    </button>
  </div>
</header>

<!-- Phones: the brand bar scrolls away with the page; the dock stays. -->
<header class="flex h-14 items-center justify-between bg-brand px-4 text-brand-fg lg:hidden">
  <a href="/" class="scroll-drift" aria-label={text().t("header.home")}><Wordmark /></a>
  <button
    type="button"
    class="press min-h-9 border border-white/60 px-2.5 font-mono text-xs active:bg-white/10"
    aria-label={text().f("header.regionOpensSettings", {
      region: prefs.current.region.toUpperCase()
    })}
    use:hit={"light"}
    onclick={() => openLayer("settings")}>{regionLabel}</button
  >
</header>
