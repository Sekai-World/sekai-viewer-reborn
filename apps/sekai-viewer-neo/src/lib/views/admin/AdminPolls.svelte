<script lang="ts">
  // The polls on the admin page: each opens its form in place, a new one at the top.
  import { adminApi } from "#lib/admin/admin-api.js";
  import Button from "#lib/components/content/Button.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import { formatDateTime } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { pollText, type Poll } from "#lib/polls/polls.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import RetryRow from "#lib/views/account/RetryRow.svelte";
  import PollEditor from "./PollEditor.svelte";

  const text = useText();
  const t = (key: string): string => text().t(key);

  let polls = $state.raw<readonly Poll[] | null>(null);
  let failed = $state(false);
  /** The poll whose form is open, "" for a new one. */
  let editing = $state<string | null>(null);

  let asked = 0;
  const load = async (): Promise<void> => {
    const turn = ++asked;
    failed = false;
    try {
      const read = await adminApi.polls();
      if (turn === asked) polls = read;
    } catch {
      if (turn === asked) failed = true;
    }
  };
  $effect(() => void load());

  const done = (): void => {
    editing = null;
    void load();
  };
  const time = (value: string): string =>
    formatDateTime(Date.parse(value), text().locale, displayTimeZone.current);
  const votesOf = (poll: Poll): number => poll.options.reduce((sum, each) => sum + each.votes, 0);
</script>

<RowList>
  <li class="flex flex-col gap-3 bg-surf p-3">
    {#if editing === ""}
      <PollEditor poll={null} ondone={done} oncancel={() => (editing = null)} />
    {:else}
      <Button size="lg" onclick={() => (editing = "")}>{t("admin.poll.new")}</Button>
    {/if}
  </li>
  {#if failed}
    <li><RetryRow onclick={load} /></li>
  {:else if polls === null}
    <li class="lanes h-14 bg-surf" aria-busy="true"></li>
  {/if}
  {#each polls ?? [] as poll (poll.id)}
    <li class="flex min-h-14 flex-col justify-center gap-3 bg-surf px-3 py-2">
      <div class="flex items-center gap-3">
        <span class="flex min-w-0 flex-1 flex-col gap-0.5">
          <span class="text-sm font-bold wrap-break-word"
            >{pollText(poll.title, text().locale)}</span
          >
          <span class="font-mono text-xs text-muted"
            >{time(poll.opensAt)} – {time(poll.closesAt)} · {text().f("vote.count", {
              count: votesOf(poll),
              number: String(votesOf(poll))
            })}</span
          >
        </span>
        {#if editing !== poll.id}
          <Button size="lg" onclick={() => (editing = poll.id)}>{t("admin.poll.edit")}</Button>
        {/if}
      </div>
      {#if editing === poll.id}
        <PollEditor {poll} ondone={done} oncancel={() => (editing = null)} />
      {/if}
    </li>
  {/each}
</RowList>
