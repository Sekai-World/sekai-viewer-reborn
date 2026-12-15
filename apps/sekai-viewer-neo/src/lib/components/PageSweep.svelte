<script lang="ts">
  // The page-change wipe (DESIGN.md › Motion): a chamfered teal panel carrying the destination's
  // name sweeps across the content area, covering the old page and uncovering the new one. It
  // exists only in the view transition's new state, whose image stays live, so its own CSS
  // animation shows through; the content area clips it.
  let { active, label }: { active: boolean; label: string } = $props();
</script>

{#if active}
  <div
    class="wipe pointer-events-none fixed inset-x-0 top-0 bottom-(--dock-space) z-35 overflow-hidden lg:top-(--shell-top) lg:bottom-0 lg:left-(--shell-left)"
    aria-hidden="true"
  >
    <div class="wipe-panel">
      <span class="wipe-stripes"></span>
      <span class="wipe-label">{label}</span>
    </div>
  </div>
{/if}
