import { isUnitCode, unitKeyByCode, rarityStars } from "@platform/sekai-domain";
import type { NeoText } from "#lib/i18n/runtime.js";
import attrCoolUrl from "@platform/image-composer/assets/card-icons/icon_attribute_cool_64.png";
import attrCuteUrl from "@platform/image-composer/assets/card-icons/icon_attribute_cute_64.png";
import attrHappyUrl from "@platform/image-composer/assets/card-icons/icon_attribute_happy_64.png";
import attrMysteriousUrl from "@platform/image-composer/assets/card-icons/icon_attribute_mysterious_64.png";
import attrPureUrl from "@platform/image-composer/assets/card-icons/icon_attribute_pure_64.png";
import skillJudgmentUp from "#lib/assets/game-icons/skill_judgment_up.webp";
import skillLifeRecovery from "#lib/assets/game-icons/skill_life_recovery.webp";
import skillScoreUp from "#lib/assets/game-icons/skill_score_up.webp";

// Labels of game values. Keys live in packages/i18n-source/sekai-viewer-neo/content.json, and
// in common.json for characters and units.

export const characterName = (text: NeoText, id: number | null | undefined): string =>
  id ? text.t(`character.${id}`) : "—";

/** A unit code of the master API ("light_sound") as its name. */
export const unitName = (text: NeoText, code: string | null | undefined): string =>
  isUnitCode(code) ? text.t(`unit.${unitKeyByCode[code]}`) : "—";

export const attrName = (text: NeoText, attr: string | null | undefined): string =>
  attr ? text.t(`content.attr.${attr}`) : "—";

/** "4★", or "Birthday". */
export const rarityName = (text: NeoText, rarity: string | null | undefined): string =>
  rarity === "rarity_birthday"
    ? text.t("content.rarity.birthday")
    : `${rarityStars(rarity ?? null)}★`;

/** The game's icon for a card attribute. */
const attrIcons: Readonly<Record<string, string>> = {
  cool: attrCoolUrl,
  cute: attrCuteUrl,
  happy: attrHappyUrl,
  mysterious: attrMysteriousUrl,
  pure: attrPureUrl
};

export const attrIcon = (attr: string | null | undefined): string | null =>
  (attr && attrIcons[attr]) || null;

/** The game's icon for a skill type (`descriptionSpriteName`), taken from the game's own UI. */
const skillIcons: Readonly<Record<string, string>> = {
  score_up: skillScoreUp,
  life_recovery: skillLifeRecovery,
  judgment_up: skillJudgmentUp
};

export const skillIcon = (kind: string | null | undefined): string | null =>
  (kind && skillIcons[kind]) || null;

export const skillName = (text: NeoText, kind: string | null | undefined): string =>
  kind ? text.t(`content.skill.${kind}`) : "—";

export const eventTypeName = (text: NeoText, type: string | null | undefined): string =>
  type ? text.t(`content.eventType.${type}`) : "—";

export const attrColors: Readonly<Record<string, string>> = {
  cute: "#ff6699",
  cool: "#4455dd",
  pure: "#33bb55",
  happy: "#ff9900",
  mysterious: "#884499"
};
