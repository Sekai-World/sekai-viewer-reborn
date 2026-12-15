<script lang="ts">
  // A content view rendered as a full page, at its own URL.
  import type { Snippet } from "svelte";
  import { page } from "$app/state";
  import { navigate } from "#lib/navigate.js";
  import { setViewContext } from "./view-context.js";

  let { children }: { children: Snippet } = $props();

  setViewContext({
    mode: "page",
    url: () => new URL(page.url.href),
    setUrl: (href) => navigate(href, { replace: true, shallow: true, state: page.state })
  });
</script>

<div class="mx-auto w-full max-w-3xl">
  {@render children()}
</div>
