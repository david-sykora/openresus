import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile, PatientSnapshot } from "@openresus/protocol";

import { createTestHost } from "../host.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import { createMonitorB8Runtime } from "../runtime.js";

import type { TestHost } from "../host.test-support.js";
import type { MonitorB8Runtime } from "../runtime.js";

const runtimes: MonitorB8Runtime[] = [];

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

/** The factory profile with the instant start, the HR alarms off (no beats are sent) and changes of the alarms. */
function profile(alarms: Partial<MonitorB8SetupProfile["alarms"]> = {}): MonitorB8SetupProfile {
  return {
    ...monitorB8FactoryProfile,
    alarms: {
      ...monitorB8FactoryProfile.alarms,
      hr: { enabled: false, high: 150, low: 50 },
      ...alarms,
    },
    simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
  };
}

interface Started {
  readonly host: TestHost;
  readonly runtime: MonitorB8Runtime;
}

/** A device on the test host with every tone verified and the `Audible & Visual` tab open. */
function start(
  setup: MonitorB8SetupProfile = profile(),
  patient: PatientSnapshot = monitoredPatient(),
): Started {
  const host = createTestHost(setup);
  host.setPatient(patient);
  const runtime = createMonitorB8Runtime(host.context, { soundStatus: () => "verified" });
  runtimes.push(runtime);
  runtime.send({ type: "press.power" });
  runtime.send({ type: "panel.open", menu: "alarmsSetup", tab: "audibleVisual" });
  return { host, runtime };
}

/** What the audio service played of the alarm tones: `play <id> <gain> <repeat>`, oldest first. */
function played(host: TestHost): readonly string[] {
  return host.audio.calls.flatMap((call) =>
    call.type === "playTone" && call.definition.id.startsWith("tone-alarm-")
      ? [
          `play ${call.definition.id} ${String(call.definition.gain)} ${String(call.definition.repeat)}`,
        ]
      : [],
  );
}

/**
 * The continuous tones that still sound after the calls to the audio service, as the audio service
 * of the browser plays them: a tone replaces a running tone of the same ID and a stop ends it.
 */
function soundingContinuous(host: TestHost): readonly string[] {
  const sounding = new Map<string, boolean>();
  for (const call of host.audio.calls) {
    if (call.type === "playTone") {
      sounding.set(call.definition.id, call.definition.repeat === "continuous");
    } else if (call.type === "stopTone") {
      sounding.delete(call.id);
    }
  }
  return [...sounding].flatMap(([id, continuous]) => (continuous ? [id] : []));
}

function step(runtime: MonitorB8Runtime, control: string, delta: -1 | 1): void {
  runtime.send({ type: "panel.step", control, delta });
}

describe("MonitorB8 volume previews through the audio service (B8-ALM-170, B8-SND-014, B8-SND-020, OQ-1484)", () => {
  it("B8-ALM-170 B8-SND-014 B8-SND-020 each change of High & Medium Priority plays one pass of tone-alarm-medium at the new volume: 8 gives 0.8, then 7 gives 0.7", () => {
    const { host, runtime } = start();
    step(runtime, "volumeHighMedium", 1);
    step(runtime, "volumeHighMedium", -1);
    expect(played(host)).toEqual([
      "play tone-alarm-medium-preview 0.8 1",
      "play tone-alarm-medium-preview 0.7 1",
    ]);
  });

  it("B8-ALM-170 B8-SND-014 B8-SND-020 each change of Low Priority plays tone-alarm-low at the new volume once", () => {
    const { host, runtime } = start();
    step(runtime, "volumeLow", -1);
    step(runtime, "volumeLow", -1);
    expect(played(host)).toEqual([
      "play tone-alarm-low-preview 0.6 1",
      "play tone-alarm-low-preview 0.5 1",
    ]);
  });

  it("B8-ALM-170 the boundaries stay and play nothing: a step above 10 and below 1 changes no volume and makes no preview", () => {
    const { host, runtime } = start(profile({ volumeHighMedium: 10, volumeLow: 1 }));
    step(runtime, "volumeHighMedium", 1);
    step(runtime, "volumeLow", -1);
    expect(played(host)).toEqual([]);
  });

  it("B8-ALM-170 B8-SND-019 a volume of 1 previews at the gain 0.1 and 10 at the full device gain", () => {
    const { host, runtime } = start(profile({ volumeHighMedium: 2 }));
    step(runtime, "volumeHighMedium", -1);
    expect(played(host)).toEqual(["play tone-alarm-medium-preview 0.1 1"]);
    const high = start(profile({ volumeHighMedium: 9 }));
    step(high.runtime, "volumeHighMedium", 1);
    expect(played(high.host)).toEqual(["play tone-alarm-medium-preview 1 1"]);
  });

  it("B8-ALM-170 OQ-1484 the preview always plays, also while a pause runs or an audio-off group is selected, because it is the feedback of the control and not an alarm", () => {
    const paused = start();
    paused.runtime.send({ type: "audio.pauseAll5" });
    step(paused.runtime, "volumeHighMedium", 1);
    expect(played(paused.host)).toEqual(["play tone-alarm-medium-preview 0.8 1"]);
    const group = start();
    group.runtime.send({ type: "audio.groupSelect", group: "all" });
    step(group.runtime, "volumeLow", 1);
    expect(played(group.host)).toEqual(["play tone-alarm-low-preview 0.8 1"]);
  });

  it("B8-ALM-170 a tone that is only planned (status unsure) plays nothing, as every tone does (B8-SND-002)", () => {
    const host = createTestHost(profile());
    host.setPatient(monitoredPatient());
    const runtime = createMonitorB8Runtime(host.context, { soundStatus: () => "unsure" });
    runtimes.push(runtime);
    runtime.send({ type: "press.power" });
    runtime.send({ type: "panel.open", menu: "alarmsSetup", tab: "audibleVisual" });
    step(runtime, "volumeHighMedium", 1);
    expect(played(host)).toEqual([]);
  });

  it("B8-ALM-170 B8-SND-020 OQ-1423 a change applies from the next pattern: the running pattern keeps its volume and the preview does not stop it; the next alarm that starts plays at the new volume", () => {
    const { host, runtime } = start(profile(), monitoredPatient({ vitals: { temperatureC: 41 } }));
    host.clock.advanceBy(1000);
    expect(played(host)).toEqual(["play tone-alarm-medium 0.7 continuous"]);
    step(runtime, "volumeHighMedium", 1);
    expect(played(host)).toEqual([
      "play tone-alarm-medium 0.7 continuous",
      "play tone-alarm-medium-preview 0.8 1",
    ]);
    host.setPatient(monitoredPatient());
    host.clock.advanceBy(1000);
    host.setPatient(monitoredPatient({ vitals: { temperatureC: 41 } }));
    host.clock.advanceBy(1000);
    expect(played(host).at(-1)).toBe("play tone-alarm-medium 0.8 continuous");
  });

  it("B8-SND-014 B8-SND-020 OQ-1423 a preview of High & Medium Priority sounds beside a running medium alarm tone and does not end it", () => {
    const { host, runtime } = start(profile(), monitoredPatient({ vitals: { temperatureC: 41 } }));
    host.clock.advanceBy(1000);
    expect(soundingContinuous(host)).toEqual(["tone-alarm-medium"]);
    step(runtime, "volumeHighMedium", 1);
    host.clock.advanceBy(5000);
    expect(soundingContinuous(host)).toEqual(["tone-alarm-medium"]);
  });
});
