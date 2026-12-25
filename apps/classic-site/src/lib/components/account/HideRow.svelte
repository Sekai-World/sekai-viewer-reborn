<script lang="ts">
  import { Switch } from "@platform/ui-classic";
  // Off the public supporters or on them, for all linked accounts.
  import { supporter } from "#classic/account/supporter.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { RowSteps } from "./row-steps.svelte.js";

  let { hidden }: { hidden: boolean } = $props();
  const text = getClassicText();
  let row = $state<HTMLElement>();
  const steps = new RowSteps<"none">("none", () => row);
  /** What was asked for, shown while sekai-api answers. */
  let asked = $state<boolean | null>(null);
  const change = async (next: boolean): Promise<void> => {
    if (steps.busy) return;
    asked = next;
    await steps.run(
      () => supporter.setHidden(next),
      () => {},
      { other: "support.ticket.problem.other" }
    );
    asked = null;
  };
</script>

<li bind:this={row} aria-busy={steps.busy || undefined}>
  <Switch
    disabled={steps.busy}
    label={text.t("support.hideMe")}
    checked={asked ?? hidden}
    onchange={change}
  />
  {#if steps.problem}
    <p class="px-3 pb-2 text-xs font-bold text-(--cv-error)" role="alert">
      {text.t(steps.problem)}
    </p>
  {/if}
</li>
