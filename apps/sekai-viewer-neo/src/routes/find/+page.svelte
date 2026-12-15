<script lang="ts">
  import magnify from "@iconify-icons/mdi/magnify";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { onMount } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import NoteLanes from "#lib/components/NoteLanes.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { takeSearchFocusRequest } from "#lib/search-focus.js";

  const text = useText();
  const q = $derived(page.url.searchParams.get("q")?.trim() ?? "");
  let field = $state<HTMLInputElement>();
  // Follows the address; typing overrides it until the address changes again.
  let query = $derived(page.url.searchParams.get("q") ?? "");

  onMount(() => {
    if (takeSearchFocusRequest()) field?.focus();
  });

  const update = (): void => {
    const value = query.trim();
    void goto(value ? `/find?q=${encodeURIComponent(value)}` : "/find", {
      replace: true,
      reset: false
    });
  };
</script>

<svelte:head><title>{text().f("page.title", { page: text().t("nav.find") })}</title></svelte:head>

<div data-reveal class="flex flex-col gap-4 px-4 pt-4 lg:px-8 lg:pt-8">
  <h1 class="sr-only lg:not-sr-only lg:text-2xl lg:font-black">{text().t("nav.find")}</h1>
  <!-- Phones search here; desktops use the field in the header. -->
  <form
    role="search"
    class="lg:hidden"
    onsubmit={(event) => {
      event.preventDefault();
      field?.blur();
    }}
  >
    <label
      class="flex min-h-12 items-center gap-2 border-2 border-brand bg-surf px-3 focus-within:border-hi"
    >
      <Icon icon={magnify} size={18} class="shrink-0 text-hi" />
      <span class="sr-only">{text().t("search.label")}</span>
      <input
        bind:this={field}
        bind:value={query}
        id="find-query"
        name="q"
        type="search"
        autocomplete="off"
        enterkeyhint="search"
        class="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        placeholder={text().t("search.placeholder")}
        oninput={update}
      />
    </label>
  </form>
  <NoteLanes class="flex min-h-48 flex-col justify-end border border-dashed border-line2">
    <div class="relative flex flex-col gap-1 p-5" aria-live="polite">
      {#if q}
        <p class="text-sm font-bold">{text().f("find.query", { query: q })}</p>
      {/if}
      <p class="text-sm text-muted">{text().t("page.notBuilt")}</p>
    </div>
  </NoteLanes>
</div>
