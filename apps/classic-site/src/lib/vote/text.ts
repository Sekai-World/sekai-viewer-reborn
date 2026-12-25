import { repoLocaleByUiLocale } from "@platform/i18n-runtime";
import { pollLanguages, type PollTexts } from "@platform/sekai-domain/account/polls";
import { toRebornLocale } from "#classic/i18n/locales.js";

export const pollText = (texts: PollTexts, locale: string): string => {
  const language = repoLocaleByUiLocale[toRebornLocale(locale)];
  const key = pollLanguages.find((candidate) => candidate === language);
  return (key && texts[key]) || texts.en;
};
