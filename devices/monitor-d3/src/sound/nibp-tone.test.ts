import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";

import { showCuff } from "../machine/nibp.test-support.js";
import { runningOn, tap } from "../machine/ui.test-support.js";
import { createSoundEngine } from "./sound-engine.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ProfilePatch } from "../machine/ui.test-support.js";
import type { SoundVolume } from "./gain.js";
import type { SoundEngine } from "./sound-engine.js";
import type { SoundStatus } from "./sound-status.js";

const rigs: MachineRig[] = [];
const engines: SoundEngine[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
  for (const engine of engines.splice(0)) {
    engine.stopAll();
  }
});

/** A running device in Monitor mode with the cuff on the patient. */
function running(patch: ProfilePatch = {}): MachineRig {
  const rig = runningOn("monitor", patch);
  rigs.push(rig);
  showCuff(rig);
  return rig;
}

/** The requests for `tone-nibp-done` that the machine made. */
function doneRequests(rig: MachineRig): readonly (SoundVolume | undefined)[] {
  return rig.sound.plays.filter((play) => play.id === "tone-nibp-done").map((play) => play.volume);
}

describe("MonitorD3 NIBP completion tone", () => {
  it("D3-NBP-028 D3-SND-016 tone-nibp-done is requested once per result at the key volume", () => {
    const rig = running({ keyVolume: 7 });
    tap(rig, "nibp");
    rig.advance(27_000);
    expect(doneRequests(rig)).toEqual([7]);
    rig.advance(120_000);
    expect(doneRequests(rig)).toEqual([7]);
    tap(rig, "nibp");
    rig.advance(30_000);
    expect(doneRequests(rig)).toEqual([7, 7]);
  });

  it("D3-NBP-028 a stop, a failure, a pulseless snapshot, a loose cuff and an interval start request no completion tone", () => {
    const stopped = running();
    tap(stopped, "nibp");
    stopped.advance(12_000);
    tap(stopped, "nibp");
    stopped.advance(60_000);
    expect(doneRequests(stopped)).toEqual([]);

    const failed = running();
    failed.send({ type: "nibp.armFailure", kind: "motion" });
    tap(failed, "nibp");
    failed.advance(40_000);
    expect(doneRequests(failed)).toEqual([]);

    const pulseless = running();
    showCuff(pulseless, { vitals: { systolic: null, diastolic: null, mean: null } });
    tap(pulseless, "nibp");
    pulseless.advance(60_000);
    expect(doneRequests(pulseless)).toEqual([]);

    const loose = runningOn("monitor");
    rigs.push(loose);
    tap(loose, "nibp");
    loose.advance(20_000);
    expect(doneRequests(loose)).toEqual([]);
  });

  it("D3-NBP-028 D3-SND-021 the start and the stop of a measurement play the key tone and nothing else", () => {
    const rig = running();
    tap(rig, "nibp");
    tap(rig, "nibp");
    expect(
      rig.sound.plays.filter((play) => play.id !== "tone-startup").map((play) => play.id),
    ).toEqual(["tone-key", "tone-key"]);
  });

  it("D3-NBP-028 D3-SND-016 OQ-2377 the engine sends nothing while the tone is unsure and plays it at the key volume once it is verified", () => {
    const rig = running({ keyVolume: 10 });
    tap(rig, "nibp");
    rig.advance(27_000);
    const requests = doneRequests(rig);
    const play = (status: SoundStatus): number => {
      const clock = createFakeClock(0);
      const audio = createRecordingAudioService(clock);
      const engine = createSoundEngine({ audio, clock, status: () => status });
      engines.push(engine);
      for (const volume of requests) {
        engine.play("tone-nibp-done", volume);
      }
      return audio.calls.filter((call) => call.type === "playTone").length;
    };
    expect(play("unsure")).toBe(0);
    expect(play("verified")).toBe(1);
  });
});
