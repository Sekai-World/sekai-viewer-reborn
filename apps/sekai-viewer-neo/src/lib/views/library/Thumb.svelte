<script lang="ts">
  import QueuedImage from "#lib/components/content/QueuedImage.svelte";
  let {
    src,
    alt = "",
    fit = "cover",
    class: className = ""
  }: { src: string | null; alt?: string; fit?: "cover" | "contain"; class?: string } = $props();
</script>

<span class={["relative block shrink-0 overflow-hidden bg-line", className]}>
  {#if src}
    <QueuedImage
      {src}
      {alt}
      class={["absolute inset-0 size-full", fit === "cover" ? "object-cover" : "object-contain"]}
    />
  {:else if alt}
    <span class="sr-only">{alt}</span>
  {/if}
</span>
