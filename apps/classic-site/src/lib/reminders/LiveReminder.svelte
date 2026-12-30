<script lang="ts">
  import type { Region } from "@platform/sekai-domain";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { reminders as push } from "./state.svelte.js";
  let { show, region }: { show: string; region: Region } = $props();
  const text = getClassicText();
  const selected = $derived(
    push.choices.switches.live && push.choices.liveReminders.includes(show)
  );
  let attempted = $state(false);
</script>

{#if push.supported}
  <button
    type="button"
    class="cv-button cv-button--primary cv-button--small"
    disabled={push.status === "saving"}
    aria-pressed={selected}
    onclick={() => {
      attempted = true;
      void push.show(show, region);
    }}>{text.t(selected ? "push.cancel" : "push.remind")}</button
  >
  {#if attempted && (push.status === "failed" || push.status === "denied")}<span role="status"
      >{text.t(`push.${push.status}`)}</span
    >{/if}
{:else}<span class="cv-caption">{text.t("push.unsupported")}</span>{/if}
