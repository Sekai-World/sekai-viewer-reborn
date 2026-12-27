<script lang="ts">
  // Independent data requested by an already selected tab. Route loads use the shell bar.
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import TransitionProgress from "../TransitionProgress.svelte";

  let { loading, fallback = false }: { loading: boolean; fallback?: boolean } = $props();
</script>

{#if prefs.level === "standard"}
  <TransitionProgress {loading} scale={prefs.scale} layer />
{:else if fallback && loading}
  <span class="nav-progress absolute inset-x-0 top-0 h-0.75" aria-hidden="true"></span>
{/if}
