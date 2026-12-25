<script lang="ts">
  const tones = {
    plain: "border-line2 bg-bg text-fg",
    soft: "border-line2 text-muted",
    inherit: "border-current text-inherit"
  };
  let { keys, tone = "plain" }: { keys: readonly string[]; tone?: keyof typeof tones } = $props();
</script>

<span class="inline-flex items-center gap-1" aria-hidden="true">
  {#each keys as key, index (index)}
    <kbd
      class={[
        "inline-flex min-w-6 items-center justify-center border px-1.5 py-0.5 font-mono text-xs",
        tones[tone]
      ]}>{key}</kbd
    >
  {/each}
</span>
