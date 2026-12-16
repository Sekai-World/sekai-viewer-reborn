import { describe, expect, it, vi } from "vitest";
import type { ModelStage } from "./model-runtime.js";
import { StageSlot } from "./stage-slot.svelte.js";

const fakeStage = (): ModelStage => ({
  motions: ["pose_default", "wave"],
  expressions: [],
  parameters: [],
  playMotion: vi.fn(),
  playExpression: vi.fn(),
  parameterValues: () => new Float32Array(0),
  setParameter: vi.fn(),
  setView: vi.fn(),
  resize: vi.fn(),
  snapshot: vi.fn(async () => null),
  destroy: vi.fn()
});

/** A loader whose loads the test finishes by hand. */
const manualLoader = () => {
  const loads: { target: string; signal: AbortSignal; finish: (stage: ModelStage) => void }[] = [];
  const fail: ((error: Error) => void)[] = [];
  const load = (_host: HTMLElement, target: string, signal: AbortSignal) =>
    new Promise<ModelStage>((resolve, reject) => {
      loads.push({ target, signal, finish: resolve });
      fail.push(reject);
    });
  return { load, loads, fail };
};

const host = {} as HTMLElement;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("stage slot", () => {
  it("shows the loaded model and destroys it when detached", async () => {
    const { load, loads } = manualLoader();
    const slot = new StageSlot(load);
    const onready = vi.fn();
    const detach = slot.attach("sd_01ichika_normal", onready)(host);
    expect(slot.status).toBe("loading");
    const stage = fakeStage();
    loads[0].finish(stage);
    await settle();
    expect(slot.stage).toBe(stage);
    expect(slot.status).toBe("ready");
    expect(onready).toHaveBeenCalledWith(stage);

    if (typeof detach === "function") detach();
    expect(stage.destroy).toHaveBeenCalledTimes(1);
    expect(slot.stage).toBeNull();
    expect(loads[0].signal.aborted).toBe(true);
  });

  it("destroys a model that finishes loading after the stage left", async () => {
    const { load, loads } = manualLoader();
    const slot = new StageSlot(load);
    const onready = vi.fn();
    const detach = slot.attach("sd_01ichika_normal", onready)(host);
    if (typeof detach === "function") detach();
    const late = fakeStage();
    loads[0].finish(late);
    await settle();
    expect(late.destroy).toHaveBeenCalledTimes(1);
    expect(onready).not.toHaveBeenCalled();
    expect(slot.stage).toBeNull();
  });

  it("keeps two slots apart", async () => {
    const first = manualLoader();
    const second = manualLoader();
    const live2d = new StageSlot(first.load);
    const chibi = new StageSlot(second.load);
    const detachLive2d = live2d.attach("v2_01ichika_unit", () => {})(host);
    const detachChibi = chibi.attach("sd_01ichika_normal", () => {})(host);
    const [a, b] = [fakeStage(), fakeStage()];
    first.loads[0].finish(a);
    second.loads[0].finish(b);
    await settle();
    chibi.playMotion("wave");
    expect(b.playMotion).toHaveBeenCalledWith("wave");
    expect(a.playMotion).not.toHaveBeenCalled();
    expect(live2d.motion).toBeNull();

    if (typeof detachChibi === "function") detachChibi();
    expect(b.destroy).toHaveBeenCalledTimes(1);
    expect(a.destroy).not.toHaveBeenCalled();
    if (typeof detachLive2d === "function") detachLive2d();
    expect(a.destroy).toHaveBeenCalledTimes(1);
  });

  it("reports a failed load and loads nothing without a target", async () => {
    const { load, loads, fail } = manualLoader();
    const slot = new StageSlot(load);
    expect(slot.attach(null, () => {})(host)).toBeUndefined();
    expect(loads).toHaveLength(0);
    slot.attach("sd_broken", () => {})(host);
    fail[0](new Error("404"));
    await settle();
    expect(slot.status).toBe("failed");
  });
});
