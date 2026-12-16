<script lang="ts">
  // The reader's stage: the chapter played with Live2D in a 16:9 canvas, with the previous and
  // next line under it. Tapping the stage (or Enter / Space on it) skips the running animation or
  // goes on. The player loads on demand (`stage/stage-session.ts`) and is torn down with this
  // component, so closing the reader or changing the chapter stops its sound.
  import chevronLeft from "@iconify-icons/mdi/chevron-left";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import refresh from "@iconify-icons/mdi/refresh";
  import textIcon from "@iconify-icons/mdi/text-long";
  import type { Region } from "@platform/sekai-domain";
  import { untrack } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import { formatPercent } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import type { Stage, StageStatus } from "./stage/stage-session.js";

  let {
    scenario,
    region,
    isCardStory,
    total,
    startLine,
    line,
    auto,
    voice,
    bleed = false,
    onLine,
    onText
  }: {
    scenario: unknown;
    region: Region;
    isCardStory: boolean;
    /** How many lines the reader shows. */
    total: number;
    /** The line to start from; null for the beginning. */
    startLine: number | null;
    /** The reader's current line, for the counter. */
    line: number | null;
    auto: boolean;
    voice: boolean;
    /** Edge to edge on narrow screens (the stage alone). */
    bleed?: boolean;
    onLine: (index: number) => void;
    /** Leaves the stage for the text. */
    onText: () => void;
  } = $props();
  const text = useText();

  let host = $state<HTMLElement>();
  let stage = $state.raw<Stage | null>(null);
  let status = $state<StageStatus>("loading");
  let failure = $state<"webgl" | "load" | null>(null);
  let progress = $state(0);
  let choices = $state<readonly string[] | null>(null);
  let attempt = $state(0);

  $effect(() => {
    const element = host;
    void attempt;
    if (!element) return;
    let active: Stage | null = null;
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    status = "loading";
    failure = null;
    progress = 0;
    choices = null;

    void (async () => {
      const session = await import("./stage/stage-session.js").catch(() => null);
      if (cancelled) return;
      if (session === null) {
        failure = "load";
        return;
      }
      if (!session.hasWebgl()) {
        failure = "webgl";
        return;
      }
      const created = untrack(() =>
        session.createStage({
          host: element,
          scenario,
          region,
          isCardStory,
          lineCount: total,
          auto,
          voice,
          textAnimation: !prefs.reducedMotion,
          events: {
            status: (next) => {
              status = next;
              if (next === "error") failure = "load";
            },
            progress: (ratio) => (progress = Math.max(progress, ratio)),
            line: (index) => onLine(index),
            choices: (next) => (choices = next)
          }
        })
      );
      active = created;
      stage = created;
      observer = new ResizeObserver(() => created.resize());
      observer.observe(element);
      await created.start(untrack(() => startLine));
    })();

    return () => {
      cancelled = true;
      observer?.disconnect();
      active?.destroy();
      stage = null;
    };
  });

  $effect(() => {
    stage?.setAuto(auto);
  });
  $effect(() => {
    stage?.setVoice(voice);
  });
  $effect(() => {
    stage?.setTextAnimation(!prefs.reducedMotion);
  });

  export const next = (): void => stage?.next();
  export const previous = (): void => stage?.previous();
  export const seek = (index: number): void => stage?.seek(index);

  const ready = $derived(failure === null && status !== "loading");
  const lineButton =
    "chamfer press inline-flex min-h-11 items-center gap-1 px-3 text-sm font-bold disabled:pointer-events-none disabled:opacity-40";
</script>

<section class="flex min-w-0 flex-col gap-2" aria-label={text().t("reader.stage")}>
  <div
    class={[
      "relative aspect-video overflow-hidden bg-black select-none",
      bleed && "-mx-4 @4xl:mx-0"
    ]}
  >
    <div bind:this={host} class="absolute inset-0"></div>
    {#if failure !== null}
      <div
        class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-surf p-4 text-center"
        role="alert"
      >
        <p class="max-w-sm text-sm font-bold">
          {text().t(failure === "webgl" ? "reader.stage.noWebgl" : "reader.stage.failed")}
        </p>
        <div class="flex flex-wrap justify-center gap-2">
          <Chip onclick={onText}
            ><Icon icon={textIcon} size={16} />{text().t("reader.stage.toText")}</Chip
          >
          {#if failure === "load"}
            <Chip onclick={() => (attempt += 1)}
              ><Icon icon={refresh} size={16} />{text().t("reader.stage.retry")}</Chip
            >
          {/if}
        </div>
      </div>
    {:else if status === "loading"}
      <div
        class="lanes absolute inset-0 flex flex-col items-center justify-center gap-3 bg-hero p-4 text-brand-fg"
        role="status"
      >
        <p class="text-sm font-bold">
          {text().f("reader.stage.loading", { percent: formatPercent(progress, text().locale) })}
        </p>
        <div class="h-1 w-2/5 bg-white/25">
          <div
            class="h-full origin-left bg-brand-tint transition-transform duration-(--dur-quick)"
            style:transform={`scaleX(${progress})`}
          ></div>
        </div>
      </div>
    {:else}
      <button
        type="button"
        class="absolute inset-0 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hi"
        aria-label={text().t("reader.stage.next")}
        onclick={next}
      ></button>
      {#if choices}
        <div
          class="absolute inset-x-0 top-1/2 flex -translate-y-1/2 flex-col items-center gap-2 p-4"
          role="group"
          aria-label={text().t("reader.stage.choices")}
        >
          {#each choices as choice, index (index)}
            <button
              type="button"
              class="chamfer press min-h-11 w-full max-w-sm bg-surf/95 px-4 text-sm font-bold text-fg hover:text-hi"
              onclick={next}>{choice}</button
            >
          {/each}
        </div>
      {/if}
    {/if}
  </div>

  <div class="flex items-center gap-1.5">
    <button
      type="button"
      class={[lineButton, "bg-surf ring-1 ring-line2 ring-inset hover:text-hi"]}
      disabled={!ready}
      onclick={previous}><Icon icon={chevronLeft} />{text().t("reader.stage.previous")}</button
    >
    <button
      type="button"
      class={[lineButton, "bg-brand text-brand-fg"]}
      disabled={!ready || status === "finished"}
      onclick={next}>{text().t("reader.stage.next")}<Icon icon={chevronRight} /></button
    >
    <p class="ml-auto font-mono text-xs text-muted" aria-live="polite">
      {#if status === "finished"}
        {text().t("reader.stage.end")}
      {:else if line !== null}
        {text().f("reader.stage.lineOf", { n: line + 1, total })}
      {/if}
    </p>
  </div>
</section>
