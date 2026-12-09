<script lang="ts">
  import Icon from "@iconify/svelte";

  let {
    id,
    icon,
    label,
    ariaLabel = label,
    title = label,
    sortIndicatorIcon,
    iconClass = "",
    inactive = false,
    busy = false,
    class: className = "",
    onclick
  }: {
    id?: string;
    icon: string;
    label: string;
    ariaLabel?: string;
    title?: string;
    sortIndicatorIcon?: string;
    /** Extra classes for the icon, such as `rtl:-scale-x-100` for a directional icon. */
    iconClass?: string;
    /**
     * Unavailable, through `aria-disabled` rather than `disabled`, so a focused button keeps
     * focus when it becomes unavailable; clicks do nothing.
     */
    inactive?: boolean;
    /** Marks the button busy (`aria-busy`) while its action is in progress. */
    busy?: boolean;
    class?: string;
    onclick: (event: MouseEvent) => void;
  } = $props();

  const baseClass = "btn btn-sm btn-square size-11 p-0";

  const buttonClass = $derived(
    [baseClass, sortIndicatorIcon ? "relative overflow-visible" : "", className]
      .filter(Boolean)
      .join(" ")
  );
</script>

<button
  {id}
  type="button"
  class={buttonClass}
  onclick={(event) => {
    if (!inactive) onclick(event);
  }}
  {title}
  aria-label={ariaLabel}
  aria-disabled={inactive ? "true" : undefined}
  aria-busy={busy ? "true" : undefined}
>
  <Icon {icon} class={iconClass ? `size-5 ${iconClass}` : "size-5"} aria-hidden="true" />
  {#if sortIndicatorIcon}
    <span
      class="absolute bottom-1 right-1 grid size-3.5 place-items-center rounded-full bg-primary-content/90 text-primary"
      aria-hidden="true"
    >
      <Icon icon={sortIndicatorIcon} class="size-3" />
    </span>
  {/if}
</button>
