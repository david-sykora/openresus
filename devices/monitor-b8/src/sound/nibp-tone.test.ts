import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock, createRecordingAudioService } from "@openresus/device-sdk";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { createTestHost } from "../host.test-support.js";
import { examplePatient } from "../machine/nibp-rig.test-support.js";
import { createMonitorB8Runtime } from "../runtime.js";
import { nibpDoneTone } from "./nibp-tone.js";
import { SOUND_STATUS } from "./sound-status.js";
import { createSoundEngine } from "./tone-engine.js";
import { TONES } from "./tone-table.js";

import type { TestHost } from "../host.test-support.js";
import type { MonitorB8Runtime } from "../runtime.js";

const SOUNDS_DOC = import.meta.glob<string>("../../../../docs/sounds.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The own gain of the tone, which the audio call carries on top of the volume (B8-SND-001). */
const OWN_GAIN = TONES["tone-nibp-done"].gain ?? 1;

const runtimes: MonitorB8Runtime[] = [];

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

/** A running device and the host behind it. */
interface Started {
  readonly host: TestHost;
  readonly runtime: MonitorB8Runtime;
}

/** A device on the normal screen with the instant start, a patient with a cuff and the recording audio service. */
function start(completedVolume: number): Started {
  const setup: MonitorB8SetupProfile = {
    ...monitorB8FactoryProfile,
    nibp: { ...monitorB8FactoryProfile.nibp, completedVolume },
    simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
  };
  const host = createTestHost(setup);
  host.setPatient(examplePatient());
  const runtime = createMonitorB8Runtime(host.context, { wallClock: host.wallClock });
  runtimes.push(runtime);
  runtime.send({ type: "press.power" });
  return { host, runtime };
}

/** The `tone-nibp-done` calls of the audio service, as the volume gain that the machine asked for: the gain of the call is that times the own gain of the tone (B8-SND-019). */
function nibpTones(host: TestHost): readonly number[] {
  return host.audio.calls.flatMap((call) =>
    call.type === "playTone" && call.definition.id === "tone-nibp-done"
      ? [Math.round(((call.definition.gain ?? 0) / OWN_GAIN) * 100) / 100]
      : [],
  );
}

describe("MonitorB8 the completed tone", () => {
  it("B8-SND-013 B8-SND-019 the tone is n / 10 of the device maximum: 0 plays nothing, 10 the maximum", () => {
    expect(nibpDoneTone(0)).toBeUndefined();
    expect(nibpDoneTone(1)).toEqual({ type: "playTone", id: "tone-nibp-done", gain: 0.1 });
    expect(nibpDoneTone(3)?.gain).toBe(0.3);
    expect(nibpDoneTone(10)?.gain).toBe(1);
  });

  it("B8-SND-013 the tone is verified, so the audio service gets it, and the status of the manifest and the table of docs/sounds.md agree", () => {
    expect(SOUND_STATUS["tone-nibp-done"]).toBe("verified");
    const doc = Object.values(SOUNDS_DOC).join("");
    expect(doc).toMatch(/\| `tone-nibp-done`\s*\| tone \|[^|]*\|[^|]*\| `verified` \|/u);
    const clock = createFakeClock(0);
    const audio = createRecordingAudioService(clock);
    const engine = createSoundEngine({ audio, clock });
    const tone = nibpDoneTone(3);
    expect(tone).toBeDefined();
    if (tone !== undefined) {
      engine.handle(tone);
    }
    expect(
      audio.calls.map((call) => (call.type === "playTone" ? call.definition.id : "?")),
    ).toEqual(["tone-nibp-done"]);
    engine.stopAll();
  });

  it("B8-NBP-029 B8-SND-013 B8-SND-020 a result plays tone-nibp-done once through the audio service at Completed NIBP Volume / 10; a cancel plays none", () => {
    const { host, runtime } = start(5);
    runtime.send({ type: "nibp.startKey" });
    host.clock.advanceBy(20_399);
    expect(nibpTones(host)).toEqual([]);
    host.clock.advanceBy(1);
    expect(nibpTones(host)).toEqual([0.5]);
    host.clock.advanceBy(60_000);
    expect(nibpTones(host)).toEqual([0.5]);
    runtime.send({ type: "nibp.startKey" });
    host.clock.advanceBy(3000);
    runtime.send({ type: "nibp.startKey" });
    host.clock.advanceBy(60_000);
    expect(nibpTones(host)).toEqual([0.5]);
  });

  it("B8-NBP-029 B8-SND-019 Completed NIBP Volume 0 is silent and 10 is the device maximum", () => {
    for (const [volume, expected] of [
      [0, []],
      [10, [1]],
    ] as const) {
      const { host, runtime } = start(volume);
      runtime.send({ type: "nibp.startKey" });
      host.clock.advanceBy(20_400);
      expect(nibpTones(host)).toEqual(expected);
    }
  });

  it("B8-SND-014 B8-NBP-072 a change of Completed NIBP Volume in the menu plays the tone once at the new volume through the audio service", () => {
    const { host, runtime } = start(3);
    runtime.send({ type: "window.open", window: "nibp" });
    runtime.send({ type: "panel.valueSet", control: "completedVolume", value: 8 });
    expect(nibpTones(host)).toEqual([0.8]);
    runtime.send({ type: "panel.valueSet", control: "completedVolume", value: 0 });
    expect(nibpTones(host)).toEqual([0.8]);
  });

  it("B8-NBP-061 B8-NBP-029 a failed measurement plays no completed tone", () => {
    const { host, runtime } = start(5);
    host.emit({ type: "setNextNibpFailure", kind: "motion" });
    runtime.send({ type: "nibp.startKey" });
    host.clock.advanceBy(30_000);
    expect(nibpTones(host)).toEqual([]);
  });
});
