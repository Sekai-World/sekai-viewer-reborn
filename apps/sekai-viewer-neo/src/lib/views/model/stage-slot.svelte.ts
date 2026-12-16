// One stage of the model viewer: the model it shows, its motion and expression, and where the
// visitor moved it. The viewer shows one stage, or two side by side (Live2D and chibi); each
// loads its model while its host element is in the page and frees its Pixi app when the model
// changes or the host leaves (another view, the layer closed).

import { untrack } from "svelte";
import type { Attachment } from "svelte/attachments";
import type { ModelStage } from "./model-runtime.js";

type Loader<T> = (host: HTMLElement, target: T, signal: AbortSignal) => Promise<ModelStage>;

export class StageSlot<T> {
  stage = $state.raw<ModelStage | null>(null);
  status = $state<"idle" | "loading" | "ready" | "failed">("idle");
  /** Bumped by "Try again" to load the same model once more. */
  attempt = $state(0);
  motion = $state<string | null>(null);
  expression = $state<string | null>(null);
  /** The model's offset from the centre, in pixels (the zoom is the viewer's, for every stage). */
  offset = $state({ x: 0, y: 0 });

  readonly #load: Loader<T>;

  constructor(load: Loader<T>) {
    this.#load = load;
  }

  /**
   * Loads `target` into the host element while it is attached (`{@attach}`), again when "Try
   * again" bumps `attempt`; `onready` plays the opening motion. Detaching, or another target,
   * aborts a load still running and destroys the stage.
   */
  attach(target: T | null, onready: (stage: ModelStage) => void): Attachment<HTMLElement> {
    return (host) => {
      void this.attempt;
      if (target === null) return;
      return untrack(() => this.#mount(host, target, onready));
    };
  }

  #mount(host: HTMLElement, target: T, onready: (stage: ModelStage) => void): () => void {
    const controller = new AbortController();
    let loaded: ModelStage | null = null;
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => loaded?.resize());
    this.status = "loading";
    this.stage = null;
    this.motion = null;
    this.expression = null;
    this.#load(host, target, controller.signal)
      .then((ready) => {
        if (controller.signal.aborted) {
          ready.destroy();
          return;
        }
        loaded = ready;
        this.stage = ready;
        this.status = "ready";
        observer?.observe(host);
        onready(ready);
      })
      .catch(() => {
        if (!controller.signal.aborted) this.status = "failed";
      });
    return () => {
      controller.abort();
      observer?.disconnect();
      loaded?.destroy();
      loaded = null;
      this.stage = null;
      this.status = "idle";
    };
  }

  playMotion(name: string): void {
    this.motion = name;
    this.stage?.playMotion(name);
  }

  playExpression(name: string): void {
    this.expression = name;
    this.stage?.playExpression(name);
  }
}
