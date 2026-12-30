<script lang="ts">
  import { onMount, tick } from "svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { account } from "#classic/account/account.svelte.js";
  import { supporter } from "#classic/account/supporter.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { createPageTitle } from "#content/lib/page-title.js";

  const text = getClassicText();
  onMount(() => {
    let left = false;
    async function finish() {
      const query = new URLSearchParams(location.search);
      await tick();
      try {
        await account.start();
        await supporter.finishPatreon(query);
      } catch {
        supporter.patreonProblem = "";
      }
      // Only the user center starts linking. Never follow a return URL from the callback.
      if (!left) await goto(`${resolve("/(classic)/user")}#my-support`, { replaceState: true });
    }
    void finish();
    return () => {
      left = true;
    };
  });
</script>

<svelte:head><title>{createPageTitle(text.t("support.mine"))}</title></svelte:head>
<h1 class="cv-page-header">{text.t("support.mine")}</h1>
<p role="status">{text.t("support.loading")}</p>
