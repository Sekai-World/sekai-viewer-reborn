<script lang="ts">
  let { size = "md" }: { size?: "md" | "lg" } = $props();
</script>

<span
  class={[
    "font-display font-black tracking-[0.02em] whitespace-nowrap font-stretch-62%",
    size === "lg" ? "text-[28px]" : "text-[22px]"
  ]}>SEKAI <span class="text-brand-tint">VIEWER</span></span
>
