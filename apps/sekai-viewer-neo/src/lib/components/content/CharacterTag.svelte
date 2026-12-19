<script lang="ts">
  // One character: their avatar with their name beside it, or the avatar alone where the whole
  // name does not fit (DESIGN.md › Game content › Characters). The name wraps to a second line
  // that the tag clips, so the choice follows the room without measuring; screen readers still
  // read it. `whole` keeps the name on the line (table cells, whose column grows to it). With
  // `nameFrom`, the name shows only from that breakpoint. `stack` puts the name under the
  // avatar, truncated.
  import { characterName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import CharAvatar from "./CharAvatar.svelte";

  let {
    id,
    size = 20,
    stack = false,
    whole = false,
    nameFrom,
    selected = false,
    class: className = "",
    nameClass = "",
    avatarClass = ""
  }: {
    id: number;
    /** The avatar's size in px. */
    size?: number;
    /** The name under the avatar instead of beside it. */
    stack?: boolean;
    /** The name always shows, on the avatar's line (a table cell grows to it). */
    whole?: boolean;
    /** The breakpoint from which the name shows; below it, the avatar alone. */
    nameFrom?: "sm" | "lg";
    selected?: boolean;
    class?: string;
    nameClass?: string;
    avatarClass?: string;
  } = $props();

  const text = useText();
  const name = $derived(characterName(text(), id));
  const hiddenName = $derived(
    nameFrom === "sm" ? "max-sm:sr-only" : nameFrom === "lg" ? "max-lg:sr-only" : ""
  );
</script>

{#if stack}
  <span class={["inline-flex min-w-0 flex-col items-center gap-1 text-center", className]}>
    <CharAvatar {id} {size} {selected} class={avatarClass} />
    <span class={["w-full min-w-0 truncate", nameClass]}>{name}</span>
  </span>
{:else}
  <span
    class={[
      "inline-flex items-center gap-x-1.5",
      whole ? "flex-nowrap" : "max-w-full min-w-0 flex-wrap overflow-hidden",
      className
    ]}
    style:height={whole ? undefined : `max(${size}px, 1lh)`}
    title={name}
  >
    <CharAvatar {id} {size} {selected} class={avatarClass} />
    <span class={["whitespace-nowrap", hiddenName, nameClass]}>{name}</span>
  </span>
{/if}
