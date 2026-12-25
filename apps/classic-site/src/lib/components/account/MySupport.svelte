<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { resolve } from "$app/paths";
  import { account } from "#classic/account/account.svelte.js";
  import { linkProviders } from "#classic/account/entitlements.js";
  import { supporter, problemKey } from "#classic/account/supporter.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { focusIsFree } from "./row-steps.svelte.js";
  import SignIn from "./SignIn.svelte";
  import SupporterBadge from "#classic/components/support/SupporterBadge.svelte";
  import LinkRow from "./LinkRow.svelte";
  import HideRow from "./HideRow.svelte";
  import TicketRow from "./TicketRow.svelte";
  import RedeemRow from "./RedeemRow.svelte";

  const text = getClassicText();
  const t = $derived(text.t);
  const sub = $derived(account.profile?.sub);
  const providers = $derived(
    linkProviders.filter(
      (provider) =>
        supporter.links?.available.includes(provider) || supporter.links?.linked.includes(provider)
    )
  );
  let levelRow = $state<HTMLElement>();
  async function showLevel(row?: HTMLElement) {
    await tick();
    if (focusIsFree(row) || focusIsFree(levelRow)) levelRow?.focus();
  }
  $effect(() => {
    if (!sub) return;
    void supporter.loadTickets();
    void supporter.loadLinks();
  });
  onDestroy(() => {
    supporter.patreonProblem = null;
  });
</script>

{#if account.enabled}
  <section
    class="cv-paper cv-elevation-1 mb-4 max-w-2xl scroll-mt-20 p-4"
    aria-labelledby="my-support-title"
    id="my-support"
  >
    <h2 class="cv-subtitle1 cv-bold" id="my-support-title">{t("support.mine")}</h2>
    {#if supporter.patreonProblem !== null}
      <p role="alert">Patreon · {t(problemKey(supporter.patreonProblem))}</p>
    {/if}
    <div class="flex flex-wrap items-center gap-2">
      {#if account.profile}
        <strong class="inline-flex min-w-0 items-center gap-1.5">
          <bdi class="wrap-anywhere">{account.profile.name}</bdi>
          {#if supporter.level}<SupporterBadge level={supporter.level} />{/if}
        </strong>
        <button
          type="button"
          class="cv-button cv-button--primary min-h-11"
          onclick={account.openPasskeys}>{t("account.passkeys")}</button
        >
        <button type="button" class="cv-button min-h-11" onclick={account.signOut}
          >{t("account.signOut")}</button
        >
      {:else}
        <SignIn />
      {/if}
      <a class="cv-button cv-button--primary min-h-11" href={resolve("/(classic)/support")}
        >{t("supportPage.title")}</a
      >
      <a class="cv-button cv-button--primary min-h-11" href={resolve("/(classic)/vote")}
        >{t("vote.title")}</a
      >
    </div>
    {#if sub}
      {#key sub}
        <p bind:this={levelRow} tabindex="-1" role="status" class="cv-body2">
          {#if supporter.level}
            {text.tf("support.badge", { level: supporter.level })}
            {#if supporter.entitlements?.until}
              · {text.tf("support.until", {
                date: new Date(supporter.entitlements.until).toLocaleDateString(text.locale)
              })}{/if}
          {/if}
        </p>
        <h3 class="cv-form-label mt-4">{t("support.tickets")}</h3>
        <ul class="cv-list">
          {#each supporter.tickets ?? [] as ticket (ticket.id)}<TicketRow
              {ticket}
              onused={showLevel}
            />{/each}
          {#if supporter.ticketsFailed}
            <li>
              <button
                type="button"
                class="cv-button min-h-11"
                onclick={() => supporter.loadTickets()}>{t("support.link.retry")}</button
              >
            </li>
          {:else if !supporter.tickets}<li aria-busy="true">{t("support.loading")}</li>{/if}
          <RedeemRow onused={showLevel} />
        </ul>
        <h3 class="cv-form-label mt-4">{t("support.link.accounts")}</h3>
        <ul class="cv-list">
          {#each providers as provider (provider)}<LinkRow
              {provider}
              linked={supporter.links?.linked.includes(provider) ?? false}
            />{/each}
          {#if supporter.linksFailed}
            <li>
              <button type="button" class="cv-button min-h-11" onclick={() => supporter.loadLinks()}
                >{t("support.link.retry")}</button
              >
            </li>
          {:else if !supporter.links}<li aria-busy="true">{t("support.loading")}</li>
          {:else if supporter.links.linked.length}<HideRow hidden={supporter.links.hidden} />
          {:else if !providers.length}<li>{t("support.noProviders")}</li>{/if}
        </ul>
      {/key}
    {/if}
  </section>
{/if}
