<script lang="ts">
  // The code field of My support: redeems a ticket's code.
  import { supporter } from "#classic/account/supporter.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { RowSteps } from "./row-steps.svelte.js";

  let { onused }: { onused: (row?: HTMLElement) => void } = $props();
  const text = getClassicText();
  const t = (key: string): string => text.t(key);
  const id = $props.id();

  let row = $state<HTMLElement>();
  let code = $state("");
  const steps = new RowSteps<"none">("none", () => row);
  const { busy, problem } = $derived(steps);

  const redeem = (event: SubmitEvent): void => {
    event.preventDefault();
    const done = (): void => {
      code = "";
      onused(row);
    };
    void steps.run(() => supporter.redeem(code.normalize("NFKC").trim()), done, {
      other: "support.ticket.problem.other"
    });
  };
</script>

<li bind:this={row} class="p-3">
  <form class="flex flex-col gap-2" onsubmit={redeem} novalidate>
    <label for={`${id}-code`} class="text-xs font-bold">{t("support.ticket.field")}</label>
    <div class="flex gap-2">
      <input
        id={`${id}-code`}
        class="min-h-11 w-full min-w-0 border border-(--cv-input-border) rounded bg-transparent px-3 font-mono text-base uppercase focus-visible:outline-2"
        type="text"
        autocomplete="off"
        autocapitalize="characters"
        spellcheck="false"
        maxlength="64"
        aria-invalid={problem !== null}
        aria-describedby={problem ? `${id}-problem` : undefined}
        bind:value={code}
      />
      <button
        type="submit"
        class="cv-button cv-button--primary min-h-11"
        aria-busy={busy}
        disabled={busy || code.trim() === ""}>{t("support.ticket.redeem")}</button
      >
    </div>
    {#if problem}
      <p id={`${id}-problem`} class="text-xs font-bold text-(--cv-error)" role="alert">
        {t(problem)}
      </p>
    {/if}
  </form>
</li>
