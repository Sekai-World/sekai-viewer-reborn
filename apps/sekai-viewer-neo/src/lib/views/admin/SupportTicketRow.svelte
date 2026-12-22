<script lang="ts">
  // A ticket on the admin page: what it is, a new code while it is unused, and taking it back.
  import { adminApi, type AdminTicket } from "#lib/admin/admin-api.js";
  import Button from "#lib/components/content/Button.svelte";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import SupporterBadge from "#lib/support/SupporterBadge.svelte";
  import AskRow from "#lib/views/account/AskRow.svelte";
  import CodeLine from "#lib/views/account/CodeLine.svelte";
  import { RowSteps } from "#lib/views/account/row-steps.svelte.js";

  let { ticket, onchanged }: { ticket: AdminTicket; onchanged: () => void } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();
  const date = (time: string): string =>
    formatDate(Date.parse(time), text().locale, displayTimeZone.current);

  let row = $state<HTMLElement>();
  let code = $state("");
  let revoked = $state(false);
  const steps = new RowSteps<"none" | "code" | "revoke">("none", () => row);
  const { step, busy, problem } = $derived(steps);

  const current = $derived(revoked ? "revoked" : ticket.state);
  const sources: Record<AdminTicket["source"], string> = {
    kofi: "Ko-fi",
    afdian: "爱发电",
    manual: ""
  };
  const facts = $derived(
    [
      ticket.source === "manual" ? t("admin.ticket.manual") : sources[ticket.source],
      date(ticket.createdAt),
      current === "revoked" ? "" : text().f("support.until", { date: date(ticket.until) }),
      ticket.sentAt ? text().f("admin.ticket.sent", { date: date(ticket.sentAt) }) : "",
      ticket.payer ?? ""
    ].filter(Boolean)
  );

  const run = (ask: () => Promise<void>): void => {
    const done = (): Promise<void> => {
      onchanged();
      return steps.show("none");
    };
    void steps.run(ask, done, { other: "support.ticket.problem.other" });
  };
  const newCode = (): void => {
    // The code shown may stop working even if the answer with the new one is lost.
    code = "";
    run(async () => {
      code = await adminApi.newCode(ticket.id);
    });
  };
  const revoke = (): void =>
    run(async () => {
      await adminApi.revoke(ticket.id);
      code = "";
      revoked = true;
    });
</script>

<li bind:this={row} class="flex min-h-14 flex-col justify-center gap-3 bg-surf px-3 py-2">
  {#if code}<CodeLine {code} />{/if}
  <div class="flex flex-wrap items-center gap-3">
    <SupporterBadge level={ticket.level} size={24} />
    <span id={`${id}-ticket`} class="flex min-w-40 flex-1 flex-col gap-0.5">
      <span class="text-sm font-bold"
        >{text().f("support.ticket.days", { days: ticket.days })} · {t(
          `admin.ticket.state.${current}`
        )}</span
      >
      <span class="font-mono text-xs break-all text-muted">{facts.join(" · ")}</span>
    </span>
    {#if step === "none" && (current === "unused" || current === "used")}
      <div class="flex gap-2">
        {#if current === "unused"}
          <Button
            size="lg"
            {busy}
            disabled={busy}
            data-step="code"
            aria-describedby={`${id}-ticket`}
            onclick={() =>
              ticket.hasCode || code ? void steps.show("code", "[data-cancel]") : newCode()}
            >{t("support.ticket.newCode")}</Button
          >
        {/if}
        <Button
          size="lg"
          disabled={busy}
          data-step="revoke"
          aria-describedby={`${id}-ticket`}
          onclick={() => steps.show("revoke", "[data-cancel]")}>{t("admin.revoke")}</Button
        >
      </div>
    {/if}
  </div>
  {#if step !== "none"}
    {@const taking = step === "revoke"}
    <AskRow
      ask={t(taking ? "admin.revokeAsk" : "support.ticket.newCodeAsk")}
      label={t(taking ? "admin.revoke" : "support.ticket.newCode")}
      {busy}
      onconfirm={taking ? revoke : newCode}
      oncancel={() => steps.cancel("none")}
    />
  {/if}
  {#if problem}<p class="text-xs font-bold text-now" role="alert">{t(problem)}</p>{/if}
</li>
