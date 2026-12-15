import type { StaticLayerName } from "../layout";
// `?inline` makes Vite (the apps' build and Vitest) embed each file as a data URL in the module
// itself, so the layers travel inside the server bundle and nothing is read from disk at runtime.
import frameL1 from "../assets/card-frames/cardFrame_L_1.png?inline";
import frameL2 from "../assets/card-frames/cardFrame_L_2.png?inline";
import frameL3 from "../assets/card-frames/cardFrame_L_3.png?inline";
import frameL4 from "../assets/card-frames/cardFrame_L_4.png?inline";
import frameLBirthday from "../assets/card-frames/cardFrame_L_bd.png?inline";
import frameM1 from "../assets/card-frames/cardFrame_M_1.png?inline";
import frameM2 from "../assets/card-frames/cardFrame_M_2.png?inline";
import frameM3 from "../assets/card-frames/cardFrame_M_3.png?inline";
import frameM4 from "../assets/card-frames/cardFrame_M_4.png?inline";
import frameMBirthday from "../assets/card-frames/cardFrame_M_bd.png?inline";
import frameMSlim1 from "../assets/card-frames/cardFrame_MSlim_1.png?inline";
import frameMSlim2 from "../assets/card-frames/cardFrame_MSlim_2.png?inline";
import frameMSlim3 from "../assets/card-frames/cardFrame_MSlim_3.png?inline";
import frameMSlim4 from "../assets/card-frames/cardFrame_MSlim_4.png?inline";
import frameMSlimBirthday from "../assets/card-frames/cardFrame_MSlim_bd.png?inline";
import frame1 from "../assets/card-frames/cardFrame_S_1.png?inline";
import frame2 from "../assets/card-frames/cardFrame_S_2.png?inline";
import frame3 from "../assets/card-frames/cardFrame_S_3.png?inline";
import frame4 from "../assets/card-frames/cardFrame_S_4.png?inline";
import frameBirthday from "../assets/card-frames/cardFrame_S_bd.png?inline";
import attrCool from "../assets/card-icons/icon_attribute_cool_64.png?inline";
import attrCute from "../assets/card-icons/icon_attribute_cute_64.png?inline";
import attrHappy from "../assets/card-icons/icon_attribute_happy_64.png?inline";
import attrMysterious from "../assets/card-icons/icon_attribute_mysterious_64.png?inline";
import attrPure from "../assets/card-icons/icon_attribute_pure_64.png?inline";
import rarityBirthday from "../assets/card-icons/rarity_birthday.png?inline";
import rarityStarAfterTraining from "../assets/card-icons/rarity_star_afterTraining.png?inline";
import rarityStarNormal from "../assets/card-icons/rarity_star_normal.png?inline";
import attrCool88 from "../assets/card-icons/icon_attribute_cool_88.png?inline";
import attrCute88 from "../assets/card-icons/icon_attribute_cute_88.png?inline";
import attrHappy88 from "../assets/card-icons/icon_attribute_happy_88.png?inline";
import attrMysterious88 from "../assets/card-icons/icon_attribute_mysterious_88.png?inline";
import attrPure88 from "../assets/card-icons/icon_attribute_pure_88.png?inline";
import masterRank1 from "../assets/master-rank/masterRank_L_1.png?inline";
import masterRank2 from "../assets/master-rank/masterRank_L_2.png?inline";
import masterRank3 from "../assets/master-rank/masterRank_L_3.png?inline";
import masterRank4 from "../assets/master-rank/masterRank_L_4.png?inline";
import masterRank5 from "../assets/master-rank/masterRank_L_5.png?inline";

const STATIC_LAYER_DATA_URLS: Readonly<Record<StaticLayerName, string>> = {
  "card-frames/cardFrame_L_1.png": frameL1,
  "card-frames/cardFrame_L_2.png": frameL2,
  "card-frames/cardFrame_L_3.png": frameL3,
  "card-frames/cardFrame_L_4.png": frameL4,
  "card-frames/cardFrame_L_bd.png": frameLBirthday,
  "card-frames/cardFrame_M_1.png": frameM1,
  "card-frames/cardFrame_M_2.png": frameM2,
  "card-frames/cardFrame_M_3.png": frameM3,
  "card-frames/cardFrame_M_4.png": frameM4,
  "card-frames/cardFrame_M_bd.png": frameMBirthday,
  "card-frames/cardFrame_MSlim_1.png": frameMSlim1,
  "card-frames/cardFrame_MSlim_2.png": frameMSlim2,
  "card-frames/cardFrame_MSlim_3.png": frameMSlim3,
  "card-frames/cardFrame_MSlim_4.png": frameMSlim4,
  "card-frames/cardFrame_MSlim_bd.png": frameMSlimBirthday,
  "card-frames/cardFrame_S_1.png": frame1,
  "card-frames/cardFrame_S_2.png": frame2,
  "card-frames/cardFrame_S_3.png": frame3,
  "card-frames/cardFrame_S_4.png": frame4,
  "card-frames/cardFrame_S_bd.png": frameBirthday,
  "card-icons/icon_attribute_cool_64.png": attrCool,
  "card-icons/icon_attribute_cute_64.png": attrCute,
  "card-icons/icon_attribute_happy_64.png": attrHappy,
  "card-icons/icon_attribute_mysterious_64.png": attrMysterious,
  "card-icons/icon_attribute_pure_64.png": attrPure,
  "card-icons/rarity_birthday.png": rarityBirthday,
  "card-icons/rarity_star_afterTraining.png": rarityStarAfterTraining,
  "card-icons/rarity_star_normal.png": rarityStarNormal,
  "card-icons/icon_attribute_cool_88.png": attrCool88,
  "card-icons/icon_attribute_cute_88.png": attrCute88,
  "card-icons/icon_attribute_happy_88.png": attrHappy88,
  "card-icons/icon_attribute_mysterious_88.png": attrMysterious88,
  "card-icons/icon_attribute_pure_88.png": attrPure88,
  "master-rank/masterRank_L_1.png": masterRank1,
  "master-rank/masterRank_L_2.png": masterRank2,
  "master-rank/masterRank_L_3.png": masterRank3,
  "master-rank/masterRank_L_4.png": masterRank4,
  "master-rank/masterRank_L_5.png": masterRank5
};

const PNG_DATA_URL_PREFIX = "data:image/png;base64,";

/** The bytes of a static layer, decoded from the data URL embedded at build time. */
export const readStaticLayer = (name: StaticLayerName): Buffer => {
  const dataUrl = STATIC_LAYER_DATA_URLS[name];
  if (!dataUrl.startsWith(PNG_DATA_URL_PREFIX)) {
    throw new Error(`Static layer ${name} was not embedded as a PNG data URL.`);
  }
  return Buffer.from(dataUrl.slice(PNG_DATA_URL_PREFIX.length), "base64");
};
