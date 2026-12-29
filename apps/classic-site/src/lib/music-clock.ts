/** "123.4s (2m 3.4s)", the actual playback time. */
export const formatPlaybackTime = (seconds: number): string => {
  const round = (value: number): string => String(Math.round(value * 10) / 10);
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const minuteLabel = minutes > 0 ? `${minutes}m ` : "";
  return `${round(seconds)}s (${minuteLabel}${round(rest)}s)`;
};

/** mm:ss, the player clock. */
export const formatPlayerClock = (seconds: number): string => {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const rest = Math.floor(safe - minutes * 60);
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
};
