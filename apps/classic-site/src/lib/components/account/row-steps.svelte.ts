import { RowSteps as SharedRowSteps } from "@platform/supporter-state/row-steps";
import { problemKey, problemOf } from "#classic/account/supporter.svelte.js";

export { focusIsFree } from "@platform/supporter-state/row-steps";

export class RowSteps<Step extends string> extends SharedRowSteps<Step> {
  constructor(first: Step, row: () => HTMLElement | undefined) {
    super(first, row, (error, fallback) => problemKey(problemOf(error), fallback));
  }
}
