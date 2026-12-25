<script lang="ts">
  import { onMount } from "svelte";
  import { resolve } from "$app/paths";
  import type { Poll } from "@platform/sekai-domain/account/polls";
  import { account } from "#classic/account/account.svelte.js";
  import { supporter } from "#classic/account/supporter.svelte.js";
  import SignIn from "#classic/components/account/SignIn.svelte";
  import PollCard from "#classic/components/vote/PollCard.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { PollVotes } from "#classic/vote/votes.svelte.js";
  import { createPageTitle } from "#content/lib/page-title.js";

  const text = getClassicText();
  const t = $derived(text.t);
  const votes = new PollVotes(null);
  let loading = $state(true);
  let now = $state(0);
  const sub = $derived(account.profile?.sub);
  const level = $derived(supporter.level ?? 0);
  const polls = $derived(votes.polls?.filter((poll) => Date.parse(poll.opensAt) <= now) ?? []);
  const open = $derived(polls.filter((poll) => Date.parse(poll.closesAt) > now));
  const closed = $derived(polls.filter((poll) => Date.parse(poll.closesAt) <= now));
  async function load() {
    loading = true;
    await votes.refresh();
    loading = false;
  }
  onMount(() => {
    now = Date.now();
    void load();
    const stop = votes.start();
    const timer = setInterval(() => {
      now = Date.now();
    }, 1000);
    return () => {
      stop();
      clearInterval(timer);
    };
  });
  $effect(() => {
    void votes.loadMine(sub, level);
  });
</script>

<svelte:head><title>{createPageTitle(t("vote.title"))}</title></svelte:head>

{#snippet card(poll: Poll, opened: boolean)}
  {#key sub}
    <PollCard
      {poll}
      open={opened}
      mine={votes.mine?.get(poll.id) ?? null}
      supporting={level > 0 && votes.mineLevel === level}
      oncast={(cast) => votes.cast(poll.id, cast)}
      onstale={() => {
        void votes.loadMine(sub, level).then(() => votes.refresh());
      }}
    />
  {/key}
{/snippet}

<h1 class="cv-page-header">{t("vote.title")}</h1>
<div class="mt-4 flex max-w-3xl flex-col gap-4">
  {#if loading}<p role="status">{t("support.loading")}</p>
  {:else if !votes.polls}<button type="button" class="cv-button min-h-11" onclick={load}
      >{t("support.link.retry")}</button
    >
  {:else if !polls.length}<p>{t("vote.none")}</p>{/if}
  {#each open as poll (poll.id)}{@render card(poll, true)}{/each}
  {#if votes.mineFailed}<button
      type="button"
      class="cv-button min-h-11"
      onclick={() => votes.loadMine(sub, level)}>{t("support.link.retry")}</button
    >{/if}
  {#if !level}
    <div class="flex flex-wrap items-center gap-3">
      <SignIn />
      <a class="cv-link cv-link--primary" href={resolve("/(classic)/support")}
        >{t("vote.support")}</a
      >
    </div>
  {/if}
  {#each closed as poll (poll.id)}{@render card(poll, false)}{/each}
</div>
