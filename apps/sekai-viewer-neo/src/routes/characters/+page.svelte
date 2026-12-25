<script lang="ts">
  import { useText } from "#lib/i18n/context.js";
  import { pageUrl } from "#lib/layers/controller.js";
  import CharacterDirectory from "#lib/views/characters/CharacterDirectory.svelte";
  import CharactersView from "#lib/views/characters/CharactersView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const text = useText();
  const oshiOnly = $derived(pageUrl().searchParams.get("oshi") === "1");
  const title = $derived(text().t(oshiOnly ? "me.oshi.title" : "nav.characters"));
</script>

<svelte:head>
  {#if !data.detail}
    <title>{text().f("page.title", { page: title })}</title>
  {/if}
</svelte:head>

{#if data.detail}
  <CharactersView data={data.detail} />
{:else}
  <div data-reveal data-results class="mx-auto w-full max-w-6xl px-4 pt-4 pb-8 lg:px-8 lg:pt-6">
    <h1 class="sr-only">{title}</h1>
    <CharacterDirectory region={data.region} {oshiOnly} />
  </div>
{/if}
