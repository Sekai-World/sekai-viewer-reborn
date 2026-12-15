// The time zone dates and times show in (Settings › Time): undefined is the visitor's own.
// The layout keeps it in step with the preference in the browser; the server renders in its own
// zone and the browser's first render replaces those texts.

export const displayTimeZone = $state<{ current: string | undefined }>({ current: undefined });
