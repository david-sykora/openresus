import { createRoot, createSignal } from "solid-js";
import { describe, expect, it } from "vitest";

import { createSignalHistory, MIN_HISTORY_RETENTION_MS } from "@openresus/device-sdk/twelve-lead";

import { hold } from "../machine/harness.test-support.js";
import { chargeToReady, asyncRig } from "../machine/manual-rig.test-support.js";
import { createScreenModel } from "./screen-model.js";

describe("the shock times that the curves read from the screen model", () => {
  it("C3-ECG-036 the model gives the curves the shock times of the machine as they are when a frame asks", () => {
    const harness = asyncRig();
    const [snapshot, setSnapshot] = createSignal(harness.actor.getSnapshot());
    harness.actor.subscribe(setSnapshot);
    const history = createSignalHistory({
      retentionMs: MIN_HISTORY_RETENTION_MS,
      mainsHz: 50,
      cprRateCpm: 110,
      motionIntensity: 0.5,
      mainsAmplitudeMv: 0.05,
    });

    createRoot((dispose) => {
      const model = createScreenModel({
        snapshot,
        tick: () => harness.clock.now(),
        signalHistory: () => history,
        historyCoveredFromMs: () => undefined,
        ecg12Window: () => undefined,
      });
      expect(model.shockTimes()).toEqual([]);
      chargeToReady(harness);
      hold(harness, "shock", 200);
      expect(model.shockTimes()).toEqual([harness.clock.now()]);
      dispose();
    });
  });
});
