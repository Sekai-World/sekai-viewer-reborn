<script lang="ts">
  // A content layer that is still loading (DESIGN.md › Layers): the layer is already open, and its
  // body shows the page-change effect the visitor chose. With the panel wipe, a panel carrying
  // the layer's name fills the body, its stripes running, and sweeps off once the content is in;
  // otherwise the thin running bar sits along the top of the body.
  import { untrack } from "svelte";
  import { prefs } from "#lib/prefs/prefs.svelte.js";

  let { loading, label }: { loading: boolean; label: string } = $props();

  const wipe = $derived(!prefs.reducedMotion && prefs.fx.page === "wipe");
  // "hold" while loading; "exit" once the content is in, until the panel has swept off.
  let phase = $state<"hold" | "exit" | null>(null);

  $effect(() => {
    const done = !loading;
    const fade = wipe;
    untrack(() => {
      if (!done) phase = "hold";
      else if (phase === "hold") phase = fade ? "exit" : null;
    });
  });
</script>

{#if phase !== null && wipe}
  <div
    class={[
      "wipe wipe-layer absolute inset-0 z-2 overflow-hidden",
      phase === "exit" && "pointer-events-none"
    ]}
    data-phase={phase}
    aria-hidden="true"
  >
    <div
      class="wipe-panel"
      onanimationend={(event) => {
        if (event.animationName === "wipe-out" && phase === "exit") phase = null;
      }}
    >
      <span class="wipe-stripes"></span>
      <span class="wipe-body">
        <span class="wipe-label">{label}</span>
        <span class="wipe-wait"></span>
      </span>
    </div>
  </div>
{:else if phase === "hold"}
  <div
    class="nav-progress pointer-events-none absolute inset-x-0 top-0 z-2 h-0.75"
    aria-hidden="true"
  ></div>
{/if}
