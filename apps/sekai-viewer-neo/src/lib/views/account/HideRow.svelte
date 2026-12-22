<script lang="ts">
  // Off the public supporters or on them (DESIGN.md › My support), for all linked accounts.
  import { supporter } from "#lib/account/supporter.svelte.js";
  import Switch from "#lib/components/Switch.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { RowSteps } from "./row-steps.svelte.js";

  let { hidden }: { hidden: boolean } = $props();
  const text = useText();
  let row = $state<HTMLElement>();
  const steps = new RowSteps<"none">("none", () => row);
  const change = (next: boolean): void =>
    void steps.run(
      () => supporter.setHidden(next),
      () => {},
      { other: "support.ticket.problem.other" }
    );
</script>

<li bind:this={row} class="bg-surf" aria-busy={steps.busy || undefined}>
  <Switch label={text().t("support.hideMe")} checked={hidden} onchange={change} />
  {#if steps.problem}
    <p class="px-3 pb-2 text-xs font-bold text-now" role="alert">{text().t(steps.problem)}</p>
  {/if}
</li>
