import { Live2DPlayer } from "./Live2DPlayer.js";
import type { Application } from "pixi.js";
import { log } from "../../core/log.js";
import type { IScenarioData } from "../../model/scenario-types.js";
import {
  SnippetAction,
  SpecialEffectType,
  SnippetProgressBehavior
} from "../../model/scenario-types.js";

import { Live2DAssetType, Live2DLoadProgressType } from "./player-types.js";
import type {
  ILive2DScenarioResource,
  ILive2DModelDataCollection,
  ILive2DControllerData,
  ILive2DLoadProgressHandler,
  ILive2DTextResolver
} from "./player-types.js";
import type { ILive2DResolvedText, ILive2DTextKind } from "../../model/live2d-model.js";
import type { StoryPlayerLogger } from "../../core/log.js";
import type { StoryDialogueLine } from "../../core/story-player.js";

import single_action from "./action/index.js";
import { parseSimpleSelectableChoices } from "./action/special_effect/SimpleSelectable.js";
import { createHowlerStoryAudioAdapter } from "./audio-adapter.js";
import { applyChannelVolumes } from "./audio-volume.js";
import { fadeOutStoryAmbience } from "./action/sound.js";
import type { PixiStoryAudioAdapter } from "./audio-adapter.js";

interface CostumeState {
  cid: number;
  costume: string;
  motion: string;
  expression: string;
  appear_time: number;
  /** Settles once the model's latest Appear action has fully shown it. */
  appearing: Promise<void> | null;
  animations: string[];
}

/**
 * True when playback may stop at `step`: end of story, any talk, or a
 * parking special effect (telop / full-screen text / choice prompt).
 */
const snippetIsCheckpoint = (
  snippets: IScenarioData["Snippets"],
  specialEffectData: IScenarioData["SpecialEffectData"],
  step: number
): boolean => {
  if (step >= snippets.length - 1) return true;
  const action = snippets[step];
  if (action.ProgressBehavior === SnippetProgressBehavior.Now) return false;
  if (action.Action === SnippetAction.Talk) return true;
  if (action.Action === SnippetAction.SpecialEffect) {
    const action_detail = specialEffectData[action.ReferenceIndex];
    return (
      action_detail.EffectType === SpecialEffectType.Telop ||
      action_detail.EffectType === SpecialEffectType.FullScreenText ||
      action_detail.EffectType === SpecialEffectType.SimpleSelectable
    );
  }
  return false;
};

export class Live2DController extends Live2DPlayer {
  scenarioData: IScenarioData;
  scenarioResource: ILive2DScenarioResource;
  modelData: ILive2DModelDataCollection[];
  /**
   * Host-provided text policy for talk/telop/full-screen text. Without one the
   * scenario's original text is displayed as-is.
   */
  textResolver: ILive2DTextResolver | undefined;
  audioAdapter: PixiStoryAudioAdapter;
  readonly logger: StoryPlayerLogger;
  model_queue: string[][];
  current_costume: CostumeState[] = [];
  private destroyed = false;

  step = 0;
  /**
   * Choice labels when playback is parked on a SimpleSelectable effect (the
   * snippet at the current step); null at any other position.
   */
  get pending_selectable(): string[] | null {
    const action = this.scenarioData.Snippets[this.step];
    if (action?.Action !== SnippetAction.SpecialEffect) return null;
    const detail = this.scenarioData.SpecialEffectData[action.ReferenceIndex];
    if (detail?.EffectType !== SpecialEffectType.SimpleSelectable) return null;
    return parseSimpleSelectableChoices(detail.StringVal);
  }
  /**
   * Set by step_until_checkpoint while silently replaying to a previous
   * checkpoint (go-back): skips delays, voices, and SEs so the visual state
   * converges without sound churn. BGM keeps playing so the scene's music
   * ends up in the correct state.
   */
  replay_silent = false;
  settings = {
    bgm_volume: 0.3,
    voice_volume: 0.8,
    se_volume: 0.8,
    text_animation: true
  };

  constructor(app: Application, stageSize: [number, number], data: ILive2DControllerData) {
    const audioAdapter = data.audioAdapter ?? createHowlerStoryAudioAdapter();
    const logger = data.logger ?? log;
    const ui_assets = {
      image: data.scenarioResource.image.filter(
        (a) => a.type === Live2DAssetType.UI || a.type === Live2DAssetType.UISheet
      ),
      audio: [],
      video: data.scenarioResource.video.filter((a) => a.type === Live2DAssetType.UIVideo)
    };
    super(app, stageSize, ui_assets, 2000, audioAdapter, logger);
    this.scenarioData = data.scenarioData;
    this.scenarioResource = data.scenarioResource;
    this.modelData = data.modelData;
    this.textResolver = data.textResolver;
    this.audioAdapter = audioAdapter;
    this.logger = logger;

    this.model_queue = this.create_model_queue();
    this.logger.log("Live2DController", "init.");
    this.logger.log("Live2DController", this.scenarioData);
    this.logger.log("Live2DController", this.scenarioResource);
    this.logger.log("Live2DController", this.modelData);
  }

  resolveText(kind: ILive2DTextKind, index: number, original: string): ILive2DResolvedText {
    const key = {
      talk: `talk_${index}`,
      telop: `telop_${index}`,
      fullscreen: `fullscreen_texts_${index}`
    }[kind];
    const resolved = this.textResolver?.resolve(key, original) ?? {
      displayText: original,
      translatedText: null
    };
    this.events.emit("textResolved", { kind, index, original, resolved });
    return resolved;
  }

  /**
   * The spoken line at a talk snippet, or null for any other snippet. Reads the
   * text policy directly so looking a line up does not emit `textResolved`.
   */
  dialogue_at(step: number): StoryDialogueLine | null {
    const action = this.scenarioData.Snippets[step];
    if (action?.Action !== SnippetAction.Talk) return null;
    const detail = this.scenarioData.TalkData[action.ReferenceIndex];
    if (!detail) return null;
    const resolved = this.textResolver?.resolve(`talk_${action.ReferenceIndex}`, detail.Body) ?? {
      displayText: detail.Body,
      translatedText: null
    };
    return {
      speaker: detail.WindowDisplayName,
      text: resolved.displayText,
      translatedText: resolved.translatedText
    };
  }

  /**
   * Create a model list used in an action.
   * New models will replace the oldest model and minimize model list change.
   * @param queue_max max queue length, range: 3+.
   * Load more than [x] models in the same scene will cause live2d sdk not update the models.
   * The number [x] is depends on the device memory...? So I chose 6 here, need more test.
   */
  create_model_queue = (queue_max = 6) => {
    const current_costume: {
      cid: number;
      costume: string;
    }[] = this.scenarioData.AppearCharacters.map((c) => ({
      cid: c.Character2dId,
      costume: c.CostumeType
    }));
    // collect costumes need in each action
    const costumes_in_action = this.scenarioData.Snippets.map((action) => {
      const costume_list: string[] = [];
      switch (action.Action) {
        case SnippetAction.CharacterLayout:
        case SnippetAction.CharacterMotion:
          {
            const detail = this.scenarioData.LayoutData[action.ReferenceIndex];
            let costume: string;
            if (detail.CostumeType !== "") {
              const costume_idx = current_costume.findIndex((m) => m.cid === detail.Character2dId);
              if (costume_idx === -1) {
                current_costume.push({
                  cid: detail.Character2dId,
                  costume: detail.CostumeType
                });
              } else {
                current_costume[costume_idx].costume = detail.CostumeType;
              }
              costume = detail.CostumeType;
            } else {
              costume = current_costume.find((m) => m.cid === detail.Character2dId)!.costume;
            }
            costume_list.push(costume);
          }
          break;
        case SnippetAction.Talk:
          {
            const detail = this.scenarioData.TalkData[action.ReferenceIndex];

            costume_list.push(
              ...detail.Motions.map(
                (mo) => current_costume.find((m) => m.cid === mo.Character2dId)!.costume
              )
            );
          }
          break;
      }
      return costume_list;
    });
    // reduce a queue
    const model_queue: string[][] = [];
    let carried_queue: string[] = [];
    for (const costumes of costumes_in_action) {
      const queue = [...carried_queue];
      costumes.forEach((m) => {
        const q_idx = queue.indexOf(m);
        if (q_idx !== -1) queue.splice(q_idx, 1);
        if (queue.length >= queue_max) queue.splice(0, 1);
        queue.push(m);
      });
      model_queue.push(queue);
      carried_queue = queue;
    }

    // find first queue at max queue length
    let first_max_idx = model_queue.findIndex((q) => q.length === queue_max);
    if (first_max_idx === -1) first_max_idx = model_queue.length - 1;
    // set all queues before the max index to the first queue at max queue length
    for (let i = 0; i < first_max_idx; i++) {
      model_queue[i] = model_queue[first_max_idx];
    }
    return model_queue;
  };
  step_until_checkpoint = async (step: number, opts?: { silent?: boolean }) => {
    this.replay_silent = opts?.silent ?? false;
    this.animate.instant = this.replay_silent;
    try {
      const snippets = this.scenarioData.Snippets;

      // create action list
      const action_list: number[][] = [];
      let current = step;
      let total_delay = 0;
      if (current === 0) action_list.push([0]);
      do {
        current++;
        // check if SnippetProgressBehavior = Now
        if (snippets[current].ProgressBehavior === SnippetProgressBehavior.Now) {
          // SnippetProgressBehavior = Now, push in the last list
          action_list.at(-1)!.push(current);
        } else {
          // SnippetProgressBehavior != Now, push a new list
          action_list.push([current]);
        }
        // sum delay time
        total_delay += snippets[current].Delay;
      } while (!snippetIsCheckpoint(snippets, this.scenarioData.SpecialEffectData, current));
      // continue if the next steps SnippetProgressBehavior = Now
      while (
        current < snippets.length - 1 &&
        snippets[current + 1].ProgressBehavior === SnippetProgressBehavior.Now
      ) {
        current++;
        action_list.at(-1)!.push(current);
      }
      this.logger.log("Live2DController", action_list);

      // clear signal
      this.animate.reset_abort();
      // if total delay time before stop > 1 seconds, clear dialog box
      if (total_delay > 1) {
        // This fade intentionally overlaps action playback and must not extend
        // the checkpoint. Observe its failure without waiting for it to finish.
        this.layers.dialog.hide(200).catch((error: unknown) => {
          this.logger.warn(
            "Live2DController",
            "Dialog hide failed during checkpoint advance:",
            error
          );
        });
      }
      // apply all actions
      let offset_ms = 0;
      for (const action_in_parallel of action_list) {
        const start_time = Date.now();
        await this.live2d_load_model(Math.max(...action_in_parallel));
        await Promise.all(
          action_in_parallel.map((a) => this.apply_action(a, Math.min(-offset_ms + 1000, 0)))
        );
        offset_ms = Date.now() - start_time;
      }

      // wait all talk sounds finished
      await this.wait_talk_sounds_finished();

      // if reach end, return -1
      return current >= snippets.length - 1 ? -1 : current;
    } finally {
      this.replay_silent = false;
      this.animate.instant = false;
    }
  };
  /**
   * Resolves once every playing talk sound has finished; aborted playback
   * resolves immediately. Silent replays skip the wait entirely.
   */
  wait_talk_sounds_finished = async () => {
    if (this.replay_silent) return;
    for (const s of this.scenarioResource.audio.filter(
      (sound) => sound.type === Live2DAssetType.Talk
    )) {
      const sound = s.data;
      if (!this.audioAdapter.isPlaying(sound)) continue;
      await new Promise<void>((resolve) => {
        if (this.animate.abort_controller.signal.aborted) {
          resolve();
          return;
        }
        this.audioAdapter.once(sound, "end", () => {
          resolve();
        });
        const abort_handler = () => {
          resolve();
          this.animate.abort_controller.signal.removeEventListener("abort", abort_handler);
        };
        this.animate.abort_controller.signal.addEventListener("abort", abort_handler);
      });
    }
  };
  apply_action = async (step: number, delay_offset_ms = 0) => {
    const action = this.scenarioData.Snippets[step];
    if (action.Delay > 0 && !this.replay_silent)
      await this.animate.delay(Math.max(action.Delay * 1000 + delay_offset_ms, 0));
    await single_action(this, action);
  };
  /**
   * apply motions. If model is T-pose,
   * and motion name or facial name is empty,
   * apply last motion/expression.
   * @param costume
   * @param motion
   * @param expression
   */
  apply_live2d_motion = async (
    costume: string,
    motion: string,
    expression: string,
    to_last_frame: boolean = false
  ) => {
    this.logger.log(
      "Live2DController",
      `apply motion${to_last_frame ? " last frame" : ""}: ${costume}|${motion}|${expression}`
    );
    // A silent replay (seeking) only needs where each motion ends, not to play it out.
    const last_frame = to_last_frame || this.replay_silent;
    const model_data = this.modelData.find((n) => n.costume === costume);
    const current_model = this.current_costume.find((p) => p.costume === costume);
    const model_obj = this.layers.live2d.find(costume);
    const wait_list = [];
    if (model_data && current_model && model_obj) {
      // if model is T-pose, update motion and expression
      if (model_obj.live2DInfo.t_pose) {
        motion = motion === "" ? current_model.motion : motion;
        expression = expression === "" ? current_model.expression : expression;
        this.logger.log(
          "Live2DController",
          `actual applied motion: ${costume}|${motion}|${expression}`
        );
      }
      wait_list.push(
        ...this.queue_motion_updates(
          model_data,
          current_model,
          costume,
          motion,
          expression,
          last_frame
        )
      );
    } else {
      const message = `${costume} model is not loaded; motion skipped.`;
      this.logger.warn("Live2DController", message);
      this.events.emit("warn", message);
    }
    await Promise.all(wait_list);
  };
  queue_motion_updates = (
    model_data: ILive2DModelDataCollection,
    current_model: CostumeState,
    costume: string,
    motion: string,
    expression: string,
    to_last_frame: boolean
  ): Promise<void>[] => {
    const wait_list: Promise<void>[] = [];
    if (expression !== "") {
      const index = model_data.data.FileReferences.Motions.Expression.map((m) => m.Name).indexOf(
        expression
      );
      if (index === -1) {
        this.logger.warn("Live2DController", `${expression} not found.`);
        this.events.emit("warn", `${expression} not found.`);
      }
      wait_list.push(
        this.layers.live2d.update_motion("Expression", costume, index, to_last_frame).then(() => {
          current_model.expression = expression;
        })
      );
    }
    if (motion !== "") {
      const index = model_data.data.FileReferences.Motions.Motion.map((m) => m.Name).indexOf(
        motion
      );
      if (index === -1) {
        this.logger.warn("Live2DController", `${motion} not found.`);
        this.events.emit("warn", `${motion} not found.`);
      }
      wait_list.push(
        this.layers.live2d.update_motion("Motion", costume, index, to_last_frame).then(() => {
          current_model.motion = motion;
        })
      );
    }
    return wait_list;
  };
  live2d_load_model = async (step: number, onLoading?: ILive2DLoadProgressHandler) => {
    const queue = this.model_queue[step];
    const current_queue = this.layers.live2d.get_model_list().map((m) => m.live2DInfo.costume);
    // destory
    current_queue
      .filter((m) => !queue.includes(m))
      .forEach((m) => this.layers.live2d.find(m)!.destroy());
    // create and load model one by one; a costume without resolvable model
    // data was already reported as a warning and is skipped here.
    const queue_to_load = queue
      .filter((m) => !current_queue.includes(m))
      .map((m) => this.modelData.find((md) => md.costume === m))
      .filter((m): m is ILive2DModelDataCollection => !!m);
    let count = 0;
    for (const m of queue_to_load) {
      if (onLoading)
        onLoading(Live2DLoadProgressType.RenderModel, count, queue_to_load.length, m.costume);
      await this.layers.live2d.load(m);
      count++;
    }
    // add effects
    this.current_costume
      .filter((c) => {
        if (c.animations.length > 0) {
          const m = this.layers.live2d.find(c.costume);
          return m?.live2DInfo.animations.length === 0;
        }
        return false;
      })
      .forEach((c) => {
        c.animations.forEach((a) => {
          this.layers.live2d.add_effect(c.costume, a as "hologram");
        });
      });
  };
  live2d_set_costume = (cid: number, costume: string) => {
    const costume_idx = this.current_costume.findIndex((p) => p.cid === cid);
    if (costume_idx === -1) {
      this.current_costume.push({
        cid: cid,
        costume: costume,
        motion: "",
        expression: "",
        appear_time: Date.now(),
        appearing: null,
        animations: []
      });
    } else {
      this.current_costume[costume_idx].costume = costume;
    }
    return costume;
  };
  live2d_get_costume = (cid: number) => {
    const costume_idx = this.current_costume.findIndex((p) => p.cid === cid);
    return costume_idx !== -1 ? this.current_costume[costume_idx].costume : undefined;
  };
  live2d_set_appear = (cid: number) => {
    const model = this.current_costume.find((p) => p.cid === cid);
    if (model) model.appear_time = Date.now();
  };
  /** Records the in-flight Appear so a parallel Clear can wait for it. */
  live2d_track_appear = (cid: number, appearing: Promise<void>) => {
    const model = this.current_costume.find((p) => p.cid === cid);
    if (model) model.appearing = appearing.catch(() => undefined);
  };
  live2d_wait_appeared = async (cid: number) => {
    await this.current_costume.find((p) => p.cid === cid)?.appearing;
  };
  /**
   * Returns the story to its first frame before a rewind replays it: the
   * stage is emptied and every model's costume/appearance history is dropped
   * (the replay rebuilds them).
   */
  reset_for_replay = () => {
    this.reset_stage();
    this.current_costume = [];
  };
  live2d_stay = async (cid: number, min_time_ms: number) => {
    // A silent replay converges the picture without waiting in real time.
    if (this.replay_silent) return;
    const model = this.current_costume.find((p) => p.cid === cid);
    if (model) {
      const duration = Date.now() - model.appear_time;
      if (duration < min_time_ms) await this.animate.delay(min_time_ms - duration);
    }
  };
  set_volume = (volume: { voice_volume?: number; bgm_volume?: number; se_volume?: number }) => {
    applyChannelVolumes(this.settings, volume, this.scenarioResource.audio, this.audioAdapter);
  };
  /** Fades out music and looping effects, e.g. when the story ends. */
  fade_out_ambience = (duration_ms: number) => {
    fadeOutStoryAmbience(this, duration_ms);
  };
  show_ui = () => {
    this.UIRoot.alpha = 1;
  };
  hide_ui = () => {
    this.UIRoot.alpha = 0;
  };
  stop_sounds = (sound_types: Live2DAssetType[], unload = false) => {
    if (sound_types.includes(Live2DAssetType.Talk)) {
      this.layers.live2d.stop_speaking();
    }
    this.scenarioResource.audio
      .filter((resource) => sound_types.includes(resource.type))
      .forEach((resource) => {
        const sound = resource.data;
        if (this.audioAdapter.isPlaying(sound)) this.audioAdapter.stop(sound);
        if (unload) this.audioAdapter.unload(sound);
      });
  };
  public destroy() {
    if (this.destroyed) return;
    this.destroyed = true;

    const loadedResource = this.scenarioResource as ILive2DScenarioResource & {
      dispose?: () => void;
    };
    if (typeof loadedResource.dispose === "function") {
      try {
        super.destroy();
      } finally {
        loadedResource.dispose();
      }
      return;
    }

    // unload all sounds
    this.stop_sounds(
      [Live2DAssetType.Talk, Live2DAssetType.BackgroundMusic, Live2DAssetType.SoundEffect],
      true
    );
    // unload all images
    this.scenarioResource.image.forEach((resource) => {
      const image = resource.data;
      image.src = "";
      image.remove();
    });
    // destroy player
    super.destroy();
  }
}
