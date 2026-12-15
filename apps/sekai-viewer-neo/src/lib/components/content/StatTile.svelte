<script lang="ts">
  // A read-only figure: square, never chamfered.
  let { label, value, mono = true }: { label: string; value: string; mono?: boolean } = $props();
</script>

<div class="flex min-w-0 flex-col gap-0.5 border border-line bg-surf px-3 py-2">
  <span class="truncate text-xs text-muted">{label}</span>
  <span class={["truncate text-base font-black", mono && "font-mono"]}>{value}</span>
</div>
