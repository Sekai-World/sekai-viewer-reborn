<script lang="ts">
  // The judgment line that sweeps across the content area during a page change. It is shown
  // only inside the view transition's new state; app.css animates its snapshot.
  let { active }: { active: boolean } = $props();
</script>

{#if active}
  <div
    class="sweep-band pointer-events-none fixed inset-y-0 left-0 z-35 w-[max(32vw,160px)] lg:top-(--shell-top) lg:left-(--shell-left)"
    aria-hidden="true"
  ></div>
{/if}
