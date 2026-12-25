import { repoLocaleByUiLocale, type SupportedUiLocale } from "@platform/i18n-runtime";
import type { PollTexts, PollLanguage } from "@platform/sekai-domain/account/polls";
export * from "@platform/sekai-domain/account/polls";

/** A poll's text in the page's language, else in English. */
export const pollText = (texts: PollTexts, uiLocale: string): string => {
  const language = repoLocaleByUiLocale[uiLocale as SupportedUiLocale] as PollLanguage | undefined;
  return (language && texts[language]) || texts.en;
};
