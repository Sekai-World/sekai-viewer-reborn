import { Container, Ticker, AlphaFilter, ColorMatrixFilter } from "pixi.js";
import type { ColorMatrix } from "pixi.js";
import BaseLayer from "./BaseLayer.js";

import type {
  ILive2DLayerData,
  ILive2DModelDataCollection,
  Ilive2DModelInfo
} from "../player-types.js";
import { createHowlerStoryAudioAdapter } from "../audio-adapter.js";
import type { PixiStoryAudioAdapter, PixiStoryLipSyncConnection } from "../audio-adapter.js";

import {
  Live2DModel,
  MotionPriority,
  MotionPreloadStrategy,
  Cubism4InternalModel
} from "@sekai-world/pixi-live2d-display-mulmotion/cubism4";
import type { Live2DModelOptions } from "@sekai-world/pixi-live2d-display-mulmotion/cubism4";

import type { Howl } from "howler";

// effects
import Hologram from "../animation/Hologram.js";

export default class Live2D extends BaseLayer {
  structure: {
    live2d: Container<Live2DModelWithInfo>;
    effect: Container;
  };
  layout_mode: "normal" | "three_models" = "normal";
  audioAdapter: PixiStoryAudioAdapter;
  private lipSyncConnection: PixiStoryLipSyncConnection | undefined;
  /** Stops the mouth that moves with the text (a line without voice, `LipSync` Text). */
  private textMouth: (() => void) | undefined;
  current_sound?: Howl;
  constructor(data: ILive2DLayerData) {
    super(data);
    this.audioAdapter = data.audioAdapter ?? createHowlerStoryAudioAdapter();
    this.structure = {
      live2d: new Container<Live2DModelWithInfo>(),
      effect: new Container()
    };
    this.root.addChild(this.structure.live2d);
    this.root.addChild(this.structure.effect);
  }

  async draw(): Promise<void> {} // NOSONAR: intentional no-op override
  protected clear_content(): void {
    this.stop_speaking();
    this.clear();
    this.structure.effect.removeChildren();
    this.layout_mode = "normal";
  }
  set_style(stage_size?: [number, number], model_list: Live2DModelWithInfo[] = []): void {
    this.stage_size = stage_size ?? this.stage_size;
    let models = model_list;
    if (model_list.length === 0) {
      models = this.get_model_list();
    }
    models
      .filter((m) => m.visible)
      .forEach((model) => {
        const live2dTrueHeight = model.internalModel.originalHeight;
        const scale = this.stage_size[1] / live2dTrueHeight;
        model.x = this.stage_size[0] * model.live2DInfo.position[0];
        model.y = this.stage_size[1] * (model.live2DInfo.position[1] + 0.3);
        model.anchor.set(0.5);
        model.scale.set(scale * (this.layout_mode === "normal" ? 2.1 : 1.8)); // 2.1, 1.8: magic number
        model.live2DInfo.animations.forEach((a) => {
          a.root.position.set(
            this.stage_size[0] * model.live2DInfo.position[0],
            this.stage_size[1]
          );
          a.set_style(this.stage_size);
        });
      });
  }

  load = async (
    model_data: ILive2DModelDataCollection,
    motionPreload = MotionPreloadStrategy.ALL
  ) => {
    const model = await Live2DModelWithInfo.from(model_data.data, {
      autoFocus: false,
      autoHitTest: false,
      breathDepth: 0.2,
      ticker: Ticker.shared,
      motionPreload: motionPreload
    });
    model.visible = false;
    const internalModel = model.internalModel;
    if (internalModel instanceof Cubism4InternalModel) {
      internalModel.coreModel.setOverwriteFlagForModelCullings(true);
    }
    internalModel.extendParallelMotionManager(2);
    const alpha = new AlphaFilter(0);
    alpha.resolution = 2;
    model.filters = [alpha];
    model.live2DInfo.cid = model_data.cid;
    model.live2DInfo.costume = model_data.costume;
    this.structure.live2d.addChild(model);
    this.logger.log("Live2DPlayer", `${model_data.costume} init.`);
  };

  get_model_list = () => {
    return this.structure.live2d.children;
  };

  load_status = (): "loaded" | "ready" => {
    return this.structure.live2d.children.length > 0 ? "loaded" : "ready";
  };

  find = (costume: string) => {
    return this.get_model_list().find((l) => l.live2DInfo.costume === costume);
  };

  clear = () => {
    // `children` is live and destroying a model removes it, so walk a copy.
    [...this.get_model_list()].forEach((o) => o.destroy());
    this.logger.log("Live2DPlayer", "live2d stage clear.");
  };

  update_motion = async (
    motion_type: "Motion" | "Expression",
    costume: string,
    motion_index: number,
    to_last_frame: boolean = false
  ) => {
    const model = this.find(costume);
    if (model) {
      model.visible = true;
      let manager = model.internalModel.parallelMotionManager[0];
      if (motion_type === "Expression") {
        manager = model.internalModel.parallelMotionManager[1];
        // reset lipsync param to 0
        this.reset_lipsync_param(model);
      }
      await manager.startMotion(motion_type, motion_index, MotionPriority.FORCE, to_last_frame);
      // A silent replay starts each motion at its last frame: there is nothing to wait for, and a
      // frame per motion makes a long seek slow (more so in a background tab).
      if (to_last_frame && this.animation_controller.instant) {
        model.live2DInfo.wait_motion = Promise.resolve();
        model.live2DInfo.t_pose = false;
        return;
      }
      model.live2DInfo.wait_motion = this.animation_controller.wrapper(
        () => {},
        () => manager.destroyed || manager.isFinished()
      );
      await model.live2DInfo.wait_motion;
      model.live2DInfo.t_pose = false;
    }
  };

  reset_lipsync_param = (model: Live2DModelWithInfo) => {
    (
      model.internalModel.coreModel as unknown as {
        setParameterValueById: (id: string, value: number, weight: number) => void;
      }
    ).setParameterValueById("ParamMouthOpenY", 0, 1);
  };

  show_model = async (costume: string, time: number) => {
    const model = this.find(costume);
    if (model?.live2DInfo.hidden === true) {
      model.visible = true;
      model.live2DInfo.hidden = false;
      await this.animation_controller.progress_wrapper((p) => {
        (model.filters![0] as AlphaFilter).alpha = p;
        model.live2DInfo.animations.forEach((a) => {
          a.root.alpha = p;
        });
      }, time);
    }
  };

  hide_model = async (costume: string, time: number) => {
    const model = this.find(costume);
    if (model?.live2DInfo.hidden === false) {
      model.live2DInfo.hidden = true;
      await this.animation_controller.progress_wrapper((p) => {
        (model.filters![0] as AlphaFilter).alpha = 1 - p;
        model.live2DInfo.animations.forEach((a) => {
          a.root.alpha = 1 - p;
        });
      }, time);
      model.visible = false;
    }
  };

  set_position = (costume: string, position: [number, number]) => {
    const model = this.find(costume);
    if (model) {
      model.visible = true;
      model.live2DInfo.position = position;
      this.set_style(this.stage_size, [model]);
    }
  };

  move = async (
    costume: string,
    from: [number, number] | undefined,
    to: [number, number],
    time: number
  ) => {
    const model = this.find(costume);
    if (model) {
      model.visible = true;
      let n_from = model.live2DInfo.position;
      if (from) {
        n_from = from;
      }
      if (n_from[0] === to[0] && n_from[1] === to[1]) return;
      await this.animation_controller.progress_wrapper((progress) => {
        model.live2DInfo.position[0] = (to[0] - n_from[0]) * progress + n_from[0];
        model.live2DInfo.position[1] = (to[1] - n_from[1]) * progress + n_from[1];
        this.set_style(this.stage_size, [model]);
      }, time);
    }
  };

  speak = (costumes: string[], sound: Howl, volume: number) => {
    this.stop_speaking();
    const models = costumes.map((c) => this.find(c)).filter((m) => !!m);
    if (models.length === 0) return;

    const connection = this.audioAdapter.connectLipSync(sound);
    this.lipSyncConnection = connection ?? undefined;
    this.current_sound = sound;
    if (connection) {
      models.forEach((model) => {
        model.internalModel.motionManager.attachAnalyzer(connection.analyser);
        this.reset_lipsync_param(model);
        model.live2DInfo.speaking = true;
        model.removeFromParent();
        this.structure.live2d.addChild(model);
      });
    }

    this.audioAdapter.once(sound, "end", () => {
      if (this.current_sound === sound) {
        this.lipSyncConnection?.disconnect();
        this.lipSyncConnection = undefined;
        this.current_sound = undefined;
        if (connection) {
          models.forEach((m) => {
            m.stopSpeaking();
            m.live2DInfo.speaking = false;
          });
        }
      }
    });
    this.audioAdapter.setVolume(sound, volume);
    this.audioAdapter.play(sound);
  };
  /**
   * Moves the mouths of `costumes` while a line without voice types out (`LipSync` Text): the
   * mouth opens with each new character and closes between them, and shuts when it stops.
   */
  speak_text = (costumes: string[], open: () => number) => {
    this.stop_text_speaking();
    const models = costumes.map((c) => this.find(c)).filter((m) => !!m);
    if (models.length === 0) return;
    const hooks = models.map((model) => {
      const internal = model.internalModel as unknown as {
        on(event: "beforeModelUpdate", listener: () => void): void;
        off(event: "beforeModelUpdate", listener: () => void): void;
        coreModel: { setParameterValueById(id: string, value: number, weight?: number): void };
      };
      const listener = () => internal.coreModel.setParameterValueById("ParamMouthOpenY", open(), 1);
      internal.on("beforeModelUpdate", listener);
      model.removeFromParent();
      this.structure.live2d.addChild(model);
      return () => {
        internal.off("beforeModelUpdate", listener);
        if (!model.destroyed) this.reset_lipsync_param(model);
      };
    });
    this.textMouth = () => hooks.forEach((off) => off());
  };
  stop_text_speaking = () => {
    this.textMouth?.();
    this.textMouth = undefined;
  };
  stop_speaking = () => {
    this.stop_text_speaking();
    this.lipSyncConnection?.disconnect();
    this.lipSyncConnection = undefined;
    if (this.current_sound) {
      this.audioAdapter.off(this.current_sound, "end");
      this.audioAdapter.stop(this.current_sound);
    }
    this.current_sound = undefined;
    // disconnect from models
    this.get_model_list().forEach((m) => {
      if (m.live2DInfo.speaking) {
        m.stopSpeaking();
        m.live2DInfo.speaking = false;
      }
    });
  };

  add_effect = (costume: string, ani_type: "hologram" = "hologram") => {
    const model = this.find(costume);
    if (model) {
      if (ani_type === "hologram") {
        // add hologram animation
        const hologram = new Hologram(this.textures);
        this.structure.effect.addChild(hologram.root);
        this.logger.log("Live2DPlayer", hologram);
        model.live2DInfo.animations.push(hologram);
        // start() runs until the effect is destroyed, so don't await it here;
        // report startup/runtime rejection while preserving that cancellation lifetime.
        Promise.resolve(hologram.start()).catch((error: unknown) => {
          this.logger.warn("Live2DPlayer", `Hologram animation failed for ${costume}:`, error);
        });
        // set alpha equals model alpha
        hologram.root.alpha = (model.filters![0] as AlphaFilter).alpha;
        // add filter
        const filter = new ColorMatrixFilter();
        filter.resolution = 2;
        /*
        R = a*R + b*G + c*B + d*A + e
        G = f*R + g*G + h*B + i*A + j
        B = k*R + l*G + m*B + n*A + o
        A = p*R + q*G + r*B + s*A + t
        */
        const R = [1.2, 0, 0, 0, 0];
        const G = [0, 1.2, 0, 0, 0];
        const B = [0, 0, 1.2, 0, 0];
        const A = [0, 0, 0, 0.8, 0];
        filter.matrix = R.concat(G, B, A) as ColorMatrix;
        model.filters?.push(filter);
      }
      this.set_style(this.stage_size, [model]);
    }
  };
  remove_effect = (costume: string, ani_type: "hologram" = "hologram") => {
    const model = this.find(costume);
    if (model) {
      if (ani_type === "hologram") {
        // remove filter
        let idx = model.filters!.findIndex((f) => f instanceof ColorMatrixFilter);
        if (idx !== -1) {
          model.filters?.splice(idx, 1);
        }
        // remove animation
        idx = model.live2DInfo.animations.findIndex((a) => a instanceof Hologram);
        if (idx !== -1) {
          model.live2DInfo.animations[idx].destroy();
          model.live2DInfo.animations.splice(idx, 1);
        }
      }
    }
  };

  destroy() {
    this.stop_speaking();
    this.structure.live2d.children.forEach((m) => m.destroy());
  }
}

class Live2DModelWithInfo extends Live2DModel {
  public live2DInfo: Ilive2DModelInfo;
  constructor(options?: Live2DModelOptions) {
    super(options);
    this.live2DInfo = Live2DModelWithInfo.createLive2DInfo();
  }

  /**
   * Builds the default model info. Kept out of the constructor body so the
   * constructor stays free of promise construction (S7059); it is called
   * synchronously, so initialization timing is unchanged.
   */
  private static createLive2DInfo(): Ilive2DModelInfo {
    return {
      cid: -1,
      costume: "",
      position: [0.5, 0.5],
      t_pose: true,
      hidden: true,
      speaking: false,
      wait_motion: Promise.resolve(),
      animations: []
    };
  }
  destroy() {
    this.live2DInfo.animations.forEach((a) => a.destroy());
    // disconnect analyzer
    this.stopSpeaking();
    super.destroy();
  }
}
