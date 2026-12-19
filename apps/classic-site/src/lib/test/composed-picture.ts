// Drives a composed `/img` picture's failures in component tests (fake timers required).
import { fireEvent } from "@testing-library/svelte";
import { vi } from "vitest";
import { COMPOSED_RETRY_DELAY_MS } from "#classic/composed-picture.svelte.js";

const image = (container: HTMLElement): HTMLImageElement => {
  const element = container.querySelector("img");
  if (!element) throw new Error("No composed picture is drawn.");
  return element;
};

/** The picture's first error, then the wait until it is requested again. */
export const failComposedPictureOnce = async (container: HTMLElement): Promise<void> => {
  await fireEvent.error(image(container));
  await vi.advanceTimersByTimeAsync(COMPOSED_RETRY_DELAY_MS);
};

/** Both errors: the layers are drawn afterwards. */
export const failComposedPicture = async (container: HTMLElement): Promise<void> => {
  await failComposedPictureOnce(container);
  await fireEvent.error(image(container));
};
