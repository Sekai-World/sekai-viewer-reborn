<script lang="ts">
  // Where Patreon sends a visitor back after they agreed (or not) to link it (DESIGN.md › My
  // support): finishes the link, then returns to the page they left, with My support open.
  import { onMount, tick } from "svelte";
  import { account } from "#lib/account/account.svelte.js";
  import { supporter } from "#lib/account/supporter.svelte.js";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { goToView } from "#lib/navigate.js";

  const text = useText();

  onMount(async () => {
    const query = new URLSearchParams(window.location.search);
    // The layout, mounted after its page, starts the account.
    await tick();
    await account.start();
    const from = await supporter.finishPatreon(query);
    // Replaces this entry, so neither Back nor the history leads to Patreon's answer.
    await goToView(from, { replaceState: true });
    openLayer("supporter");
  });
</script>

<svelte:head
  ><title>{text().f("page.title", { page: text().t("support.mine") })}</title></svelte:head
>

<div class="mx-auto flex w-full max-w-3xl flex-col p-4 lg:p-8">
  <h1 class="sr-only">{text().t("support.mine")}</h1>
  <div class="lanes h-24 border border-line bg-surf" aria-busy="true"></div>
</div>
