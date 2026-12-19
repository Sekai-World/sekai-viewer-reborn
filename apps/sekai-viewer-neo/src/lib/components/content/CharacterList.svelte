<script lang="ts">
  // Several characters on one line: avatars with names when the whole line fits, otherwise the
  // avatars alone, each still named for screen readers and in a tooltip (DESIGN.md › Game
  // content › Characters). The width with names is measured on an invisible copy, so the choice
  // follows the room as it changes.
  import { characterName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import CharAvatar from "./CharAvatar.svelte";

  let {
    ids,
    size = 24,
    label,
    link = false,
    class: className = "",
    nameClass = "text-sm font-bold"
  }: {
    ids: readonly number[];
    /** The avatars' size in px. */
    size?: number;
    /** The list's name for screen readers. */
    label?: string;
    /** Each character opens their page. */
    link?: boolean;
    class?: string;
    nameClass?: string;
  } = $props();

  const text = useText();
  const gapPx = 8;

  let room = $state(0);
  let needed = $state(0);
  // Until measured (and on the server), the avatars alone: they fit anywhere.
  const named = $derived(room > 0 && needed > 0 && needed <= room);

  const itemClass = $derived(["inline-flex shrink-0 items-center gap-1.5", nameClass]);
</script>

{#snippet item(id: number, withName: boolean)}
  <CharAvatar {id} {size} alt={withName ? "" : characterName(text(), id)} />
  {#if withName}<span class="whitespace-nowrap">{characterName(text(), id)}</span>{/if}
{/snippet}

<!-- Spans with list roles: the list may sit inside a button or a link. -->
<span class={["relative block min-w-0", className]} bind:clientWidth={room}>
  <span
    role="list"
    class={["flex items-center", named ? "flex-nowrap" : "flex-wrap"]}
    style:gap="{gapPx}px"
    aria-label={label}
  >
    {#each ids as id (id)}
      <span
        role="listitem"
        class="flex shrink-0"
        title={named ? undefined : characterName(text(), id)}
      >
        {#if link}
          <a href={`/characters?c=${id}`} class={[itemClass, "hover:text-hi"]}
            >{@render item(id, named)}</a
          >
        {:else}
          <span class={itemClass}>{@render item(id, named)}</span>
        {/if}
      </span>
    {/each}
  </span>
  <!-- The line as it would be with names, to measure it. -->
  <span
    class="pointer-events-none invisible absolute top-0 left-0 flex w-max flex-nowrap"
    style:gap="{gapPx}px"
    aria-hidden="true"
    bind:clientWidth={needed}
  >
    {#each ids as id (id)}
      <span class={itemClass}
        ><span class="shrink-0" style:width="{size}px" style:height="{size}px"></span><span
          class="whitespace-nowrap">{characterName(text(), id)}</span
        ></span
      >
    {/each}
  </span>
</span>
