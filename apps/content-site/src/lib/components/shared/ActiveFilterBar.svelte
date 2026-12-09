<script lang="ts">
  import Icon from "@iconify/svelte";
  import { PlaceholderImage, UnitIconBadge } from "@platform/ui-shell";
  import { tick } from "svelte";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import { getChipFocusTargetKey, type ActiveFilterChip } from "./active-filter-bar.js";

  let {
    countLabel,
    chips,
    removeLabel,
    clearAllLabel,
    filterButtonId,
    onRemove,
    onClearAll
  }: {
    /** The result count line, or null while the count is unknown. */
    countLabel: string | null;
    chips: readonly ActiveFilterChip[];
    /** The accessible name of a chip, for example "Remove filter: Exclusive". */
    removeLabel: (label: string) => string;
    clearAllLabel: string;
    /** Takes focus when the last chip is removed or after Clear all. */
    filterButtonId: string;
    onRemove: (chip: ActiveFilterChip) => void;
    onClearAll: () => void;
  } = $props();

  const chipButtons: Record<string, HTMLButtonElement | null> = $state({});

  const focusFilterButton = (): void => {
    document.getElementById(filterButtonId)?.focus();
  };

  const remove = async (chip: ActiveFilterChip): Promise<void> => {
    const targetKey = getChipFocusTargetKey(
      chips.map((entry) => entry.key),
      chip.key
    );
    onRemove(chip);
    await tick();
    // The page ignores a removal while its list is still loading; the chip then stays focused.
    if (chips.some((entry) => entry.key === chip.key)) return;
    const target = targetKey ? chipButtons[targetKey] : null;
    if (target) target.focus();
    else focusFilterButton();
  };

  const clearAll = async (): Promise<void> => {
    onClearAll();
    await tick();
    if (chips.length === 0) focusFilterButton();
  };
</script>

{#if countLabel !== null || chips.length > 0}
  <div class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
    {#if countLabel !== null}
      <p class="text-sm text-(--archive-text-muted) tabular-nums">{countLabel}</p>
    {/if}
    {#if chips.length > 0}
      <ul class="flex min-w-0 flex-wrap items-center gap-2">
        {#each chips as chip (chip.key)}
          <li class="min-w-0">
            <button
              bind:this={chipButtons[chip.key]}
              type="button"
              class={`btn btn-ghost h-11 min-h-11 max-w-full flex-nowrap gap-2 rounded-full border-(--archive-border-subtle) pe-2.5 font-semibold text-(--archive-text-strong) ${chip.icon ? "ps-1.5" : "ps-3.5"}`}
              aria-label={removeLabel(chip.label)}
              onclick={() => void remove(chip)}
            >
              {#if chip.icon}
                <span class="inline-flex shrink-0" aria-hidden="true">
                  {#if chip.icon.kind === "unit"}
                    <UnitIconBadge
                      unit={chip.icon.unit}
                      variant="sm"
                      fallbackLabel={chip.label}
                      mapNoneToPiapro={chip.icon.mapNoneToPiapro ?? false}
                    />
                  {:else if chip.icon.kind === "character"}
                    <CharacterAvatar
                      src={getLocalCharacterThumbnailAssetURL(chip.icon.characterId)}
                      label={chip.label}
                      characterId={chip.icon.characterId}
                      variant="xs"
                      decorative
                    />
                  {:else if chip.icon.kind === "image"}
                    <PlaceholderImage
                      src={chip.icon.src}
                      alt=""
                      class="size-7 object-contain"
                      loading="lazy"
                      decoding="async"
                    />
                  {:else}
                    <span class="grid size-7 place-items-center">
                      <Icon icon={chip.icon.icon} class="size-5" />
                    </span>
                  {/if}
                </span>
              {/if}
              <span class="truncate">{chip.label}</span>
              <Icon icon="mdi:close" class="size-4 shrink-0 opacity-70" aria-hidden="true" />
            </button>
          </li>
        {/each}
        {#if chips.length >= 2}
          <li>
            <button
              type="button"
              class="btn btn-link min-h-11 px-1 text-primary"
              onclick={() => void clearAll()}
            >
              {clearAllLabel}
            </button>
          </li>
        {/if}
      </ul>
    {/if}
  </div>
{/if}
