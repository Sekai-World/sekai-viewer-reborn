<script lang="ts">
  // "Happening now": the accent badge with a live dot.
  let { label = "ON AIR" }: { label?: string } = $props();
</script>

<span
  class="chamfer inline-flex items-center gap-1.5 bg-now px-2 py-0.5 font-mono text-[11px] font-bold text-white"
>
  <span class="size-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none"></span>
  {label}
</span>
