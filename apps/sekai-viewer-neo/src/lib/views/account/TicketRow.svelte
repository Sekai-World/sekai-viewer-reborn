<script lang="ts">
  // One unused ticket in My support (DESIGN.md › My support): use it, asked once in place, or
  // take out a code to give away, shown until the sheet closes.
  import { supporter } from "#lib/account/supporter.svelte.js";
  import Button from "#lib/components/content/Button.svelte";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import type { SupporterTicket } from "#lib/support/entitlements.js";
  import SupporterBadge from "#lib/support/SupporterBadge.svelte";
  import { RowSteps } from "./row-steps.svelte.js";

  let { ticket, onused }: { ticket: SupporterTicket; onused: () => void } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);

  let row = $state<HTMLElement>();
  let code = $state("");
  let copied = $state<"no" | "yes" | "failed">("no");
  const steps = new RowSteps<"none" | "use" | "code">("none", () => row);
  const { step, busy, problem } = $derived(steps);
  const other = "support.ticket.problem.other";

  const use = (): void => {
    void steps.run(() => supporter.useTicket(ticket.id), onused, { other });
  };
  const take = (): void => {
    const ask = async (): Promise<void> => {
      code = await supporter.ticketCode(ticket.id);
      copied = "no";
    };
    void steps.run(ask, () => steps.show("code"), { other });
  };
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      copied = "yes";
    } catch {
      copied = "failed";
    }
  };
</script>

<li bind:this={row} class="flex min-h-14 flex-col justify-center gap-3 bg-surf px-3 py-2">
  {#if step === "code"}
    <div class="flex items-center gap-3">
      <span class="min-w-0 flex-1 font-mono text-base font-bold break-all select-all">{code}</span>
      <Button size="lg" onclick={copy}
        ><span aria-live="polite"
          >{t(
            copied === "yes" ? "share.copied" : copied === "no" ? "share.copy" : "share.copyFailed"
          )}</span
        ></Button
      >
    </div>
  {/if}
  <div class="flex flex-wrap items-center gap-3">
    <SupporterBadge level={ticket.level} size={24} />
    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="text-sm font-bold">{text().f("support.ticket.days", { days: ticket.days })}</span
      >
      <span class="font-mono text-xs text-muted"
        >{text().f("support.ticket.until", {
          date: formatDate(Date.parse(ticket.expiresAt), text().locale, displayTimeZone.current)
        })}</span
      >
    </span>
    {#if step !== "use"}
      <div class="flex gap-2">
        <Button size="lg" {busy} disabled={busy} onclick={take}
          >{t(ticket.hasCode ? "support.ticket.newCode" : "support.ticket.code")}</Button
        >
        <Button size="lg" variant="primary" disabled={busy} onclick={() => steps.show("use")}
          >{t("support.ticket.use")}</Button
        >
      </div>
    {/if}
  </div>
  {#if step === "use"}
    <p class="text-sm font-bold">{t("support.ticket.useAsk")}</p>
    <div class="flex gap-2">
      <button
        type="button"
        class="press min-h-11 px-4 text-sm font-bold hover:text-hi"
        disabled={busy}
        onclick={() => steps.show("none")}>{t("settings.data.cancel")}</button
      >
      <Button size="lg" variant="primary" {busy} disabled={busy} onclick={use}
        >{t("support.ticket.use")}</Button
      >
    </div>
  {/if}
  {#if problem}<p class="text-xs font-bold text-now" role="alert">{t(problem)}</p>{/if}
</li>
