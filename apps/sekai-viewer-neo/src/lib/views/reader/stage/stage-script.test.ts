import { Live2DAssetType } from "@platform/live2d-story-player";
import { scenarioLines } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import {
  lineAtStep,
  nextCheckpoint,
  playbackScenario,
  previousStep,
  stageMap,
  stageMedia,
  stageUi,
  stepBeforeLine
} from "./stage-script.js";

const NOW = 0;
const WAIT = 1;
const talk = (name: string, body: string, voice: string | null) => ({
  TalkCharacters: [{ Character2dId: 1 }],
  WindowDisplayName: name,
  Body: body,
  LipSync: 1,
  Motions: [],
  Voices: voice ? [{ Character2dId: 1, VoiceId: voice, Volume: 1 }] : []
});
const effect = (type: number, value: string) => ({
  EffectType: type,
  StringVal: value,
  StringValSub: value,
  Duration: 0,
  IntVal: 0
});

/** Place, talk (+ motion), empty talk, caption, talk, sound effect. */
const raw = {
  ScenarioId: "event_01_01",
  FirstBackground: "bg_a",
  FirstBgm: "bgm01",
  FirstLayout: [
    {
      Character2dId: 1,
      CostumeType: "v2_01ichika_school",
      MotionName: "w-normal01",
      FacialName: "face_normal01",
      OffsetX: 0,
      PositionSide: 4
    }
  ],
  AppearCharacters: [{ Character2dId: 1, CostumeType: "v2_01ichika_school" }],
  Snippets: [
    { Action: 6, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 },
    { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 },
    { Action: 4, ProgressBehavior: NOW, ReferenceIndex: 0, Delay: 0 },
    { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 1, Delay: 0 },
    { Action: 6, ProgressBehavior: WAIT, ReferenceIndex: 1, Delay: 0 },
    { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 2, Delay: 0 },
    { Action: 7, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 }
  ],
  TalkData: [talk("Ichika", "Hello.", "v01"), talk("Ichika", "", null), talk("Saki", "Hi!", "v02")],
  LayoutData: [],
  SpecialEffectData: [effect(18, "Classroom"), effect(8, "Evening")],
  SoundData: [{ PlayMode: 0, Bgm: "", Se: "se00001", Volume: 1, SeBundleName: "", Duration: 0 }]
};

const data = (): NonNullable<ReturnType<typeof playbackScenario>> => {
  const result = playbackScenario(raw);
  if (result === null) throw new Error("fixture is not a scenario");
  return result;
};

describe("playbackScenario", () => {
  it("puts the first layout, music and background in front without changing the input", () => {
    const before = JSON.stringify(raw);
    const scenario = data();
    expect(JSON.stringify(raw)).toBe(before);
    expect(scenario.Snippets).toHaveLength(raw.Snippets.length + 3);
    expect(scenario.Snippets.slice(0, 3).map((snippet) => snippet.Action)).toEqual([2, 7, 6]);
    expect(scenario.SpecialEffectData.at(-1)).toMatchObject({
      EffectType: 7,
      StringValSub: "bg_a"
    });
    expect(scenario.SoundData.at(-1)).toMatchObject({ Bgm: "bgm01" });
    expect(scenario.LayoutData.at(-1)).toMatchObject({
      Type: 2,
      CostumeType: "v2_01ichika_school"
    });
  });

  it("refuses what is not a scenario", () => {
    expect(playbackScenario(null)).toBeNull();
    expect(playbackScenario({ Snippets: "x" })).toBeNull();
    expect(playbackScenario({ Snippets: [{}] })).toBeNull();
  });
});

describe("stage map", () => {
  it("stops where the player stops, with trailing immediate snippets", () => {
    const scenario = data();
    expect(nextCheckpoint(scenario, 0)).toBe(5);
    expect(nextCheckpoint(scenario, 8)).toBe(-1);
    expect(stageMap(scenario).steps).toEqual([0, 5, 6, 7, 8]);
  });

  it("stops at a choice only when it asks for one, as the player does", () => {
    const withChoice = (value: string) => {
      const scenario = data();
      const choice = scenario.SpecialEffectData.length;
      return {
        ...scenario,
        Snippets: [
          { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 },
          { Action: 6, ProgressBehavior: WAIT, ReferenceIndex: choice, Delay: 0 },
          { Action: 1, ProgressBehavior: WAIT, ReferenceIndex: 2, Delay: 0 },
          { Action: 7, ProgressBehavior: WAIT, ReferenceIndex: 0, Delay: 0 }
        ],
        SpecialEffectData: [...scenario.SpecialEffectData, effect(23, value)]
      } as typeof scenario;
    };
    expect(nextCheckpoint(withChoice("『はい』/『いいえ』"), 0)).toBe(1);
    expect(nextCheckpoint(withChoice("『はい』"), 0)).toBe(2);
  });

  it("finds the reader's lines, as many as the text reader shows", () => {
    const map = stageMap(data());
    expect(map.lines).toEqual([3, 4, 7, 8]);
    expect(map.lines).toHaveLength(scenarioLines(raw, { isCardStory: false }).length);
  });

  it("maps steps to lines and lines to steps", () => {
    const map = stageMap(data());
    expect([0, 5, 6, 7, 8, -1].map((step) => lineAtStep(map, step))).toEqual([-1, 1, 1, 2, 3, 3]);
    expect([0, 1, 2, 3].map((line) => stepBeforeLine(map, line))).toEqual([0, 0, 6, 7]);
    expect(stepBeforeLine(map, 99)).toBe(7);
    expect([0, 5, 6, 7, 8].map((step) => previousStep(map, step))).toEqual([0, 0, 5, 6, 7]);
  });
});

describe("stage assets", () => {
  it("lists each background, sound and voice once, on its bucket path", () => {
    expect(stageMedia(data(), false)).toEqual([
      {
        identifier: "bgm01",
        type: Live2DAssetType.BackgroundMusic,
        path: "sound/scenario/bgm/bgm01/bgm01.mp3"
      },
      {
        identifier: "bg_a",
        type: Live2DAssetType.BackgroundImage,
        path: "scenario/background/bg_a/bg_a.webp"
      },
      {
        identifier: "v01",
        type: Live2DAssetType.Talk,
        path: "sound/scenario/voice/event_01_01/v01.mp3"
      },
      {
        identifier: "v02",
        type: Live2DAssetType.Talk,
        path: "sound/scenario/voice/event_01_01/v02.mp3"
      },
      {
        identifier: "se00001",
        type: Live2DAssetType.SoundEffect,
        path: "sound/scenario/se/se_pack00001/se00001.mp3"
      }
    ]);
  });

  it("uses the card voice folder for card stories", () => {
    const voices = stageMedia(data(), true).filter((asset) => asset.type === Live2DAssetType.Talk);
    expect(voices[0].path).toBe("sound/card_scenario/voice/event_01_01/v01.mp3");
  });

  it("adds effect sheets only when the scenario uses them", () => {
    expect(stageUi(data()).map((asset) => asset.identifier)).toEqual([
      "ui/text_underline",
      "ui/text_background",
      "ui/black_wipe"
    ]);
    const sekai = data();
    sekai.Snippets.push({
      Action: 6,
      ProgressBehavior: 1,
      ReferenceIndex: sekai.SpecialEffectData.length,
      Delay: 0
    });
    sekai.SpecialEffectData.push(effect(20, ""));
    expect(stageUi(sekai).at(-1)).toMatchObject({
      identifier: "ui/tex_scenario_tri_01",
      path: "scenario/effect/hologram/tex_scenario_tri_01.webp"
    });
  });
});
