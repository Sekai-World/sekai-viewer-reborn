// The poll form's values and what it sends (DESIGN.md › Admin).
import type { PollInput } from "#lib/admin/admin-api.js";
import { pollLanguages, type Poll, type PollLanguage, type PollTexts } from "#lib/polls/polls.js";

export type FormTexts = Record<PollLanguage, string>;
export type FormOption = {
  readonly key: string;
  /** Null for a new option. */
  readonly id: string | null;
  readonly votes: number;
  text: FormTexts;
};
export type PollForm = {
  title: FormTexts;
  /** The local date and time of `datetime-local`. */
  opensAt: string;
  closesAt: string;
  options: FormOption[];
};

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 20;

const DAY_MS = 86_400_000;
const pad = (value: number): string => String(value).padStart(2, "0");

/** A time as `datetime-local` holds it, in the browser's time zone. */
export const toLocalInput = (time: number): string => {
  const date = new Date(time);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const formTexts = (texts?: PollTexts): FormTexts =>
  Object.fromEntries(pollLanguages.map((each) => [each, texts?.[each] ?? ""])) as FormTexts;

let keys = 0;
export const newOption = (): FormOption => ({
  key: `new-${++keys}`,
  id: null,
  votes: 0,
  text: formTexts()
});

/** The form of a poll, or of a new one that opens now for a week. */
export const formOf = (poll: Poll | null, now: number): PollForm => ({
  title: formTexts(poll?.title),
  opensAt: toLocalInput(poll ? Date.parse(poll.opensAt) : now),
  closesAt: toLocalInput(poll ? Date.parse(poll.closesAt) : now + 7 * DAY_MS),
  options: poll
    ? poll.options.map(({ id, votes, text }) => ({ key: id, id, votes, text: formTexts(text) }))
    : [newOption(), newOption()]
});

const textsOf = (texts: FormTexts): PollTexts | null => {
  const filled = pollLanguages.flatMap((each) =>
    texts[each].trim() ? [[each, texts[each].trim()]] : []
  );
  return texts.en.trim() ? (Object.fromEntries(filled) as PollTexts) : null;
};

/** What the form sends, or null while something is missing. A time left as it was stays exact. */
export const inputOf = (form: PollForm, poll: Poll | null): PollInput | null => {
  const timeOf = (value: string, before?: string): number =>
    before !== undefined && toLocalInput(Date.parse(before)) === value
      ? Date.parse(before)
      : Date.parse(value);
  const title = textsOf(form.title);
  const opensAt = timeOf(form.opensAt, poll?.opensAt);
  const closesAt = timeOf(form.closesAt, poll?.closesAt);
  const options = form.options.flatMap(({ id, text }) => {
    const texts = textsOf(text);
    return texts ? [{ ...(id === null ? {} : { id }), text: texts }] : [];
  });
  const complete =
    title !== null &&
    closesAt > opensAt &&
    options.length === form.options.length &&
    options.length >= MIN_OPTIONS;
  return complete
    ? {
        title,
        opensAt: new Date(opensAt).toISOString(),
        closesAt: new Date(closesAt).toISOString(),
        options
      }
    : null;
};
