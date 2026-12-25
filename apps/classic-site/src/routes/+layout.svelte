<!--
  The shell lives in the (classic) group's layout. This file exists because SvelteKit's dev
  server looks for its built-in root layout relative to the working directory, which is the
  app folder and not this project's root; a root layout here avoids that lookup.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import type { Snippet } from "svelte";
  import { account } from "#classic/account/account.svelte.js";

  let { children }: { children: Snippet } = $props();

  onMount(() => {
    void account.start();
  });
</script>

{@render children()}
