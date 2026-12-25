<script lang="ts">
  import type { SupporterLevel } from "#classic/account/entitlements.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  let { level }: { level: SupporterLevel } = $props();
  const text = getClassicText();
  const colors = { 1: "#56677a", 2: "#1d64d8", 3: "#9333ea", 4: "#b45309" };
  const label = $derived(text.tf("support.badge", { level }));
</script>

<svg viewBox="0 0 24 24" width="22" height="22" class="shrink-0" role="img" aria-label={label}>
  <title>{label}</title>
  <path
    fill={colors[level]}
    stroke="currentColor"
    stroke-opacity=".35"
    d="M12 1 22 6v12l-10 5L2 18V6z"
  />
  <path fill="white" opacity=".22" d="M12 1 22 6l-10 6L2 6z" />
  <path
    fill="white"
    d="M12 18.6l-1-.9c-3.4-3.1-5.6-5.1-5.6-7.6 0-2 1.6-3.6 3.6-3.6 1.2 0 2.3.6 3 1.4.7-.8 1.8-1.4 3-1.4 2 0 3.6 1.6 3.6 3.6 0 2.5-2.2 4.5-5.6 7.6z"
  />
</svg>
