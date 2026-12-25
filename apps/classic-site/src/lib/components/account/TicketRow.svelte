<script lang="ts">
  // One unused ticket in My support: use it, or take out a code to give
  // away, shown until the sheet closes. What cannot be undone is asked once in place.
  import { problemOf, supporter } from "#classic/account/supporter.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { SupporterTicket } from "#classic/account/entitlements.js";
  import AskRow from "./AskRow.svelte";
  import CodeLine from "./CodeLine.svelte";
  import { RowSteps } from "./row-steps.svelte.js";

  let { ticket, onused }: { ticket: SupporterTicket; onused: () => void } = $props();
  const text = getClassicText();
  const t = (key: string): string => text.t(key);
  const id = $props.id();

  let row = $state<HTMLElement>();
  let code = $state("");
  /** It was used or taken back elsewhere: there is nothing left to do with it. */
  let gone = $state(false);
  const steps = new RowSteps<"none" | "use" | "code">("none", () => row);
  const { step, busy, problem } = $derived(steps);

  const run = (ask: () => Promise<void>, done: () => unknown): void => {
    const asked = async (): Promise<void> => {
      try {
        await ask();
      } catch (error) {
        gone = problemOf(error) === "UNKNOWN_TICKET";
        throw error;
      }
    };
    void steps.run(asked, done, { other: "support.ticket.problem.other" });
  };
  const use = (): void => run(() => supporter.useTicket(ticket.id), onused);
  const take = (): void => {
    // The code shown may stop working even if the answer with the new one is lost.
    code = "";
    run(
      async () => {
        code = await supporter.ticketCode(ticket.id);
      },
      () => steps.show("none")
    );
  };
</script>

<li bind:this={row} class="flex min-h-14 flex-col justify-center gap-3 px-3 py-2">
  {#if code && !gone}<CodeLine {code} />{/if}
  <div class="flex flex-wrap items-center gap-3">
    <strong>{text.tf("support.badge", { level: ticket.level })}</strong>
    <span id={`${id}-ticket`} class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="text-sm font-bold">{text.tf("support.ticket.days", { days: ticket.days })}</span>
      <span class="font-mono text-xs cv-caption"
        >{text.tf("support.ticket.until", {
          date: new Date(ticket.expiresAt).toLocaleDateString(text.locale)
        })}</span
      >
    </span>
    {#if step === "none" && !gone}
      <div class="flex gap-2">
        <button
          type="button"
          class="cv-button cv-button--primary min-h-11"
          aria-busy={busy}
          disabled={busy}
          data-step="code"
          aria-describedby={`${id}-ticket`}
          onclick={() => (ticket.hasCode ? void steps.show("code", "[data-cancel]") : take())}
          >{t(ticket.hasCode ? "support.ticket.newCode" : "support.ticket.code")}</button
        >
        <button
          type="button"
          class="cv-button cv-button--primary min-h-11 cv-button--contained"
          disabled={busy}
          data-step="use"
          aria-describedby={`${id}-ticket`}
          onclick={() => steps.show("use", "[data-cancel]")}>{t("support.ticket.use")}</button
        >
      </div>
    {/if}
  </div>
  {#if step !== "none" && !gone}
    {@const using = step === "use"}
    <AskRow
      ask={t(
        !using
          ? "support.ticket.newCodeAsk"
          : ticket.hasCode
            ? "support.ticket.useAskCode"
            : "support.ticket.useAsk"
      )}
      label={t(using ? "support.ticket.use" : "support.ticket.newCode")}
      {busy}
      onconfirm={using ? use : take}
      oncancel={() => steps.cancel("none")}
    />
  {/if}
  {#if problem}<p class="text-xs font-bold text-(--cv-error)" role="alert">
      {t(problem)}
    </p>{/if}
</li>
