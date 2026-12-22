// A row of My support that works in place (LinkRow, TicketRow, RedeemRow): the step it shows, one
// request at a time with what went wrong, and where the focus goes.
import { tick } from "svelte";
import { problemKey, problemOf } from "#lib/account/supporter.svelte.js";

export class RowSteps<Step extends string> {
  /** What the row shows under its name. */
  step = $state() as Step;
  busy = $state(false);
  /** The text that says what went wrong. */
  problem = $state<string | null>(null);
  readonly #row: () => HTMLElement | undefined;

  constructor(first: Step, row: () => HTMLElement | undefined) {
    this.step = first;
    this.#row = row;
  }

  /** Whether the focus is nowhere or in this row: never take it from another control. */
  #focusIsFree(): boolean {
    const focused = document.activeElement;
    return !focused || focused === document.body || this.#row()?.contains(focused) === true;
  }

  /** Shows a step with the focus on its first control (the row's button when it closes). */
  async show(next: Step): Promise<void> {
    const free = this.#focusIsFree();
    this.step = next;
    this.problem = null;
    await tick();
    if (free) this.#row()?.querySelector<HTMLElement>("input, button")?.focus();
  }

  /**
   * Runs one request at a time, then `done`. A failure is said under the row (`failed`, or what
   * sekai-api's code means, or `other`), with the focus back on the control that asked: it was
   * disabled meanwhile.
   */
  async run(
    ask: () => Promise<void>,
    done: () => unknown,
    { failed, other }: { failed?: string; other?: string } = {}
  ): Promise<void> {
    if (this.busy) return;
    const asked = document.activeElement;
    this.busy = true;
    this.problem = null;
    try {
      await ask();
    } catch (error) {
      this.problem = failed ?? problemKey(problemOf(error), other);
    }
    this.busy = false;
    if (this.problem === null) {
      await done();
      return;
    }
    await tick();
    if (this.#focusIsFree() && asked instanceof HTMLElement && this.#row()?.contains(asked)) {
      asked.focus();
    }
  }
}
