<script lang="ts">
  let {
    loading,
    scale,
    layer = false
  }: { loading: boolean; scale: number; layer?: boolean } = $props();

  let phase = $state<"running" | "finishing" | null>(null);

  // Wait one --dur-quick before mounting. A retargeted load keeps the same line and momentum.
  $effect(() => {
    if (!loading) {
      if (phase === "running") phase = "finishing";
      return;
    }
    if (phase !== null) return;
    const timer = setTimeout(() => (phase = "running"), 180 * scale);
    return () => clearTimeout(timer);
  });
</script>

{#if phase}
  <div
    class={[
      "pointer-events-none right-0 overflow-hidden",
      layer
        ? "absolute top-0 left-0 z-50 lg:z-2"
        : "fixed top-[env(safe-area-inset-top)] left-0 z-70 lg:top-(--shell-top) lg:left-(--shell-left) lg:z-35"
    ]}
    data-transition-bar={phase}
    data-page-bar={layer ? undefined : ""}
    aria-hidden="true"
    onanimationend={(event) => {
      if (event.animationName === "fade-out" && phase === "finishing") phase = null;
    }}
  ></div>
{/if}
