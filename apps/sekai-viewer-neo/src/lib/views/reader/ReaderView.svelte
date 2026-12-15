<script lang="ts">
  // Not built yet: replaced by the real view.
  let { data }: { data: Record<string, unknown> } = $props();
</script>

<pre class="p-4 font-mono text-xs whitespace-pre-wrap text-muted">{JSON.stringify(
    Object.keys(data)
  )}</pre>
