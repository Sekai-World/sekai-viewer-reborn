import { expect, it } from "vitest";
import { formatPlaybackTime, formatPlayerClock } from "./music-clock.js";

it("formats classic's playback time and player clock", () => {
  expect(formatPlaybackTime(123.44)).toBe("123.4s (2m 3.4s)");
  expect(formatPlaybackTime(42)).toBe("42s (42s)");
  expect(formatPlayerClock(83.9)).toBe("01:23");
  expect(formatPlayerClock(Number.NaN)).toBe("00:00");
});
