<script lang="ts">
  import closeIcon from "@iconify-icons/mdi/close";
  import { onMount, type Snippet } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import LayerLoading from "./LayerLoading.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { layerIn, layerOut } from "#lib/motion/layer-transition.js";
  import { dragOffsetFor, shouldDismiss } from "./drag.js";
  import type { LayerPresentation } from "./layers.js";

  type Crumb = { readonly label: string; readonly depth: number };

  let {
    presentation,
    title,
    crumbs,
    depth,
    top,
    desktop,
    reduced,
    scale,
    onclose,
    oncrumb,
    loading = false,
    children
  }: {
    presentation: LayerPresentation;
    title: string;
    /** The way here: the page, then each layer below this one. */
    crumbs: readonly Crumb[];
    depth: number;
    /** This is the top layer; the ones below are covered and inert. */
    top: boolean;
    desktop: boolean;
    reduced: boolean;
    /** How much longer animations take (settings › Animation speed). */
    scale: number;
    onclose: () => void;
    oncrumb: (depth: number) => void;
    /** A content layer still loading its data: its body shows the loading effect. */
    loading?: boolean;
    children: Snippet;
  } = $props();

  const text = useText();
  const titleId = $props.id();
  let panel = $state<HTMLElement>();

  // ---- drag to dismiss (touch) ----
  let drag = $state<{ startY: number; lastY: number; lastT: number; velocity: number } | null>(
    null
  );
  let offset = $state(0);
  const canDrag = $derived(!desktop);

  const onpointerdown = (event: PointerEvent): void => {
    if (!canDrag || event.button !== 0 || (event.target as Element).closest("button, a")) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    drag = { startY: event.clientY, lastY: event.clientY, lastT: event.timeStamp, velocity: 0 };
  };
  const onpointermove = (event: PointerEvent): void => {
    if (drag === null) return;
    const dt = Math.max(1, event.timeStamp - drag.lastT);
    drag.velocity = (event.clientY - drag.lastY) / dt;
    drag.lastY = event.clientY;
    drag.lastT = event.timeStamp;
    offset = dragOffsetFor(event.clientY - drag.startY);
  };
  const onpointerup = (): void => {
    if (drag === null) return;
    const dismiss = shouldDismiss(offset, drag.velocity);
    drag = null;
    if (dismiss) onclose();
    else offset = 0;
  };

  // ---- focus: into the layer on open, back to the opener on close ----
  onMount(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected && !opener.closest("[inert]")) opener.focus({ preventScroll: true });
    };
  });

  const motion = $derived({ presentation, desktop, reduced, scale, dragOffset: () => offset });
  const coveredClass = $derived(
    top
      ? ""
      : desktop
        ? presentation === "sheet"
          ? "-translate-x-6"
          : "scale-[0.985]"
        : "-translate-y-2 scale-[0.94]"
  );
</script>

<div
  bind:this={panel}
  role="dialog"
  aria-modal={presentation === "sheet" || !desktop ? "true" : undefined}
  aria-labelledby={titleId}
  tabindex="-1"
  inert={!top}
  data-layer-depth={depth}
  class={[
    "fixed flex flex-col outline-none",
    presentation === "sheet" &&
      !desktop &&
      "inset-x-0 bottom-0 bg-surf pb-[env(safe-area-inset-bottom)]",
    presentation === "sheet" &&
      desktop &&
      "inset-y-0 right-0 w-[min(440px,100vw)] border-l border-line bg-surf",
    presentation === "full" && !desktop && "inset-0 bg-bg",
    presentation === "full" &&
      desktop &&
      "top-(--shell-top) right-0 bottom-0 left-(--shell-left) bg-bg",
    !drag && "transition-[transform,opacity] duration-(--dur-layer) ease-(--m-ease-out)",
    coveredClass
  ]}
  style:z-index={41 + 2 * depth}
  style:top={presentation === "sheet" && !desktop
    ? `calc(env(safe-area-inset-top) + ${40 + 32 * depth}px)`
    : undefined}
  style:transform={offset !== 0 ? `translateY(${offset}px)` : undefined}
  in:layerIn={motion}
  out:layerOut={motion}
>
  {#if presentation === "sheet"}
    <span class="draw-line absolute inset-x-0 top-0 z-1 h-0.75 origin-left bg-hi" aria-hidden="true"
    ></span>
  {/if}
  <!-- Dragging the header down is a touch shortcut for the close button beside it. -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <header
    class={[
      "flex shrink-0 touch-none items-center gap-1 select-none",
      presentation === "full" && !desktop
        ? "h-13 bg-brand pr-1 pl-4 text-brand-fg"
        : "min-h-14 border-b border-line pr-2 pl-4",
      canDrag && "cursor-grab active:cursor-grabbing"
    ]}
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
  >
    {#if canDrag && presentation === "sheet"}
      <span class="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 bg-line2" aria-hidden="true"
      ></span>
    {/if}
    <div class="flex min-w-0 flex-1 flex-col justify-center py-1">
      {#if crumbs.length > 0 && !(presentation === "full" && !desktop)}
        <nav aria-label={text().t("layer.breadcrumb")}>
          <ol class="flex min-w-0 items-center gap-1 font-mono text-xs text-muted">
            {#each crumbs as crumb (crumb.depth)}
              <li class="flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  class="min-h-6 truncate hover:text-hi"
                  onclick={() => oncrumb(crumb.depth)}>{crumb.label}</button
                >
                <span aria-hidden="true">›</span>
              </li>
            {/each}
          </ol>
        </nav>
      {/if}
      <h2 id={titleId} class="truncate text-base font-black">{title}</h2>
    </div>
    <button
      type="button"
      class="press group/close flex size-11 shrink-0 items-center justify-center hover:bg-(--lane)"
      aria-label={text().t("layer.close")}
      title={desktop ? `${text().t("layer.close")} (Esc)` : undefined}
      onclick={onclose}
    >
      <span
        class="flex transition-transform duration-(--dur-layer) ease-(--m-ease-spring) group-hover/close:rotate-90"
        ><Icon icon={closeIcon} /></span
      >
    </button>
  </header>
  <div class="relative flex min-h-0 flex-1 flex-col">
    <div class="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-busy={loading}>
      {@render children()}
    </div>
    <LayerLoading {loading} label={title} />
  </div>
</div>
