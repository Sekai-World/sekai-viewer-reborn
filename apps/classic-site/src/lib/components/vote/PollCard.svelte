<script lang="ts">
  // One poll: its options with their counts. Who has votes gives them out here,
  // then sends them together; with one vote an option is pressed, with more each has − and +.
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import {
    sameVotes,
    totalOf,
    withVotes,
    type MyVotes,
    type Poll,
    type Votes
  } from "@platform/sekai-domain/account/polls";
  import { RowSteps } from "#classic/components/account/row-steps.svelte.js";

  import { pollText } from "#classic/vote/text.js";
  let {
    poll,
    open,
    mine,
    supporting,
    oncast,
    onstale
  }: {
    poll: Poll;
    open: boolean;
    /** The visitor's votes here, or null signed out. */
    mine: MyVotes | null;
    supporting: boolean;
    oncast: (votes: Votes) => Promise<void>;
    /** What the page shows of this poll is out of date. */
    onstale: () => void;
  } = $props();
  const text = getClassicText();
  const t = (key: string): string => text.t(key);
  const say = (option: Poll["options"][number]): string => pollText(option.text, text.locale);

  const total = $derived(poll.options.reduce((sum, option) => sum + option.votes, 0));
  const closes = $derived(Date.parse(poll.closesAt));

  const cast = $derived(mine?.votes ?? {});
  /** The votes as given out here and not sent yet. */
  let draft = $state.raw<Votes | null>(null);
  // An option can be gone since.
  const shown = $derived.by((): Votes => {
    if (!draft) return cast;
    const ids = poll.options.map((option) => option.id);
    return Object.fromEntries(Object.entries(draft).filter(([id]) => ids.includes(id)));
  });
  const allowance = $derived(mine?.allowance ?? 0);
  const left = $derived(allowance - totalOf(shown));
  const voting = $derived(open && mine !== null && (allowance > 0 || totalOf(cast) > 0));
  /** One vote is given by pressing an option, more with − and +. */
  const picking = $derived(allowance === 1 && totalOf(cast) <= 1);
  /** The support behind these votes already votes here for another account. */
  const usedElsewhere = $derived(open && supporting && mine !== null && !voting);
  const tooMany = $derived(left < 0 && totalOf(shown) > 0);
  const changed = $derived(!sameVotes(shown, cast));

  let row = $state<HTMLElement>();
  const steps = new RowSteps<"none">("none", () => row);
  const { busy, problem } = $derived(steps);

  const give = (id: string, count: number): void => {
    steps.problem = null;
    draft = picking && count > 0 ? { [id]: 1 } : withVotes(shown, id, count);
  };
  const send = (): void => {
    const votes = shown;
    const ask = async (): Promise<void> => {
      try {
        await oncast(votes);
      } catch (error) {
        // Also without a code: the votes may have arrived all the same.
        onstale();
        throw error;
      }
    };
    const done = (): Promise<void> => {
      draft = null;
      return steps.show("none", "[data-mine]");
    };
    void steps.run(ask, done, { other: "support.ticket.problem.other" });
  };
</script>

<section bind:this={row} class="cv-paper cv-elevation-1 p-4">
  <h2 class="cv-subtitle1 cv-bold wrap-anywhere">{pollText(poll.title, text.locale)}</h2>
  <p class="cv-caption">
    {text.tf(open ? "vote.closes" : "vote.closed", {
      date: new Date(closes).toLocaleString(text.locale)
    })}
  </p>
  <ul class="cv-list">
    {#each poll.options as option (option.id)}
      {@const given = shown[option.id] ?? 0}
      {@const share = total > 0 ? option.votes / total : 0}
      <li class="relative flex min-h-14 items-center gap-3 overflow-hidden px-3 py-2">
        <span
          class="absolute inset-0 origin-left bg-(--cv-primary) opacity-15"
          style:transform={`scaleX(${share})`}
          aria-hidden="true"
        ></span>
        <span class="relative flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="text-sm font-bold wrap-break-word">{say(option)}</span>
          <span class="font-mono text-xs cv-caption"
            >{text.tf("vote.count", {
              count: option.votes,
              number: option.votes.toLocaleString(text.locale)
            })} · {share.toLocaleString(text.locale, {
              style: "percent",
              maximumFractionDigits: 1
            })}{#if given > 0 && !voting}
              · {text.tf("vote.mineHere", { count: given })}{/if}</span
          >
        </span>
        {#if voting && picking}
          <button
            type="button"
            class="cv-button cv-button--primary min-h-11 relative"
            class:cv-button--contained={given > 0}
            aria-pressed={given > 0}
            aria-label={`${t(given > 0 ? "vote.picked" : "vote.title")}: ${say(option)}`}
            disabled={busy}
            onclick={() => give(option.id, given > 0 ? 0 : 1)}
            >{t(given > 0 ? "vote.picked" : "vote.title")}</button
          >
        {:else if voting}
          <span
            class="relative flex items-center gap-1"
            role="group"
            aria-label={text.tf("vote.mineFor", { option: say(option) })}
          >
            <button
              type="button"
              class="cv-button cv-button--primary min-h-11 w-11 px-0!"
              aria-label={t("vote.less")}
              disabled={busy || given === 0}
              onclick={() => given > 0 && give(option.id, given - 1)}>−</button
            >
            <span class="w-7 text-center font-mono text-base font-bold tabular-nums">{given}</span>
            <button
              type="button"
              class="cv-button cv-button--primary min-h-11 w-11 px-0!"
              aria-label={t("vote.more")}
              disabled={busy || left <= 0}
              onclick={() => left > 0 && give(option.id, given + 1)}>+</button
            >
          </span>
        {/if}
      </li>
    {/each}
    {#if voting}
      <li class="flex min-h-14 flex-wrap items-center gap-3 px-3 py-2">
        <span
          class="min-w-0 flex-1 text-sm font-bold outline-none"
          role="status"
          tabindex="-1"
          data-mine>{text.tf("vote.mine", { used: totalOf(shown), all: allowance })}</span
        >
        <button
          type="button"
          class="cv-button cv-button--primary min-h-11 cv-button--contained"
          aria-busy={busy}
          disabled={busy || !changed || tooMany}
          onclick={send}>{t(totalOf(cast) > 0 ? "vote.change" : "vote.send")}</button
        >
        {#if changed && (problem || tooMany)}
          <p class="w-full text-xs font-bold text-(--cv-error)" role="alert">
            {t(problem ?? "vote.problem.notEnough")}
          </p>
        {/if}
      </li>
    {:else if usedElsewhere}
      <li class="flex min-h-14 items-center px-3 py-2 text-sm font-bold">
        {t("vote.usedElsewhere")}
      </li>
    {/if}
  </ul>
</section>
