<script lang="ts">
  // The question a row asks in place before what cannot be undone, with Cancel.
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  let {
    ask,
    label,
    busy,
    onconfirm,
    oncancel
  }: {
    ask: string;
    label: string;
    busy: boolean;
    onconfirm: () => void;
    oncancel: () => void;
  } = $props();
  const text = getClassicText();
</script>

<p class="text-sm font-bold">{ask}</p>
<div class="flex gap-2">
  <button type="button" class="cv-button min-h-11" disabled={busy} data-cancel onclick={oncancel}
    >{text.t("support.cancel")}</button
  >
  <button
    type="button"
    class="cv-button cv-button--primary min-h-11 cv-button--contained"
    aria-busy={busy}
    disabled={busy}
    onclick={onconfirm}>{label}</button
  >
</div>
