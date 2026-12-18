import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { ecgFactsOf } from "./machine/ecg-selectors.js";
import { ASYSTOLE, cabledPatient, patientWith } from "./monitoring/patient.test-support.js";
import { createMonitorD3Runtime } from "./runtime.js";
import { createRecordingSoundPort } from "./sound/sound-port.test-support.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorD3Runtime } from "./runtime.js";
import type { RecordingSoundPort } from "./sound/sound-port.test-support.js";

const runtimes: MonitorD3Runtime[] = [];

/** A test host with the device running on it and mains on. */
interface Started extends TestHost {
  readonly runtime: MonitorD3Runtime;
  readonly sound: RecordingSoundPort;
}

function start(): Started {
  const setup: MonitorD3SetupProfile = {
    ...monitorD3FactoryProfile,
    simulation: { ...monitorD3FactoryProfile.simulation, mains: true },
  };
  const host = createTestHost(setup);
  const sound = createRecordingSoundPort();
  const runtime = createMonitorD3Runtime(host.context, { wallClock: host.wallClock, sound });
  runtimes.push(runtime);
  return { ...host, runtime, sound };
}

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

describe("MonitorD3 runtime and the patient", () => {
  it("D3-ECG-041 a patient snapshot of the host reaches the machine in every power state: the device keeps the latest one for the switch-on", () => {
    const { runtime, setPatient } = start();
    setPatient(cabledPatient());
    expect(runtime.snapshot().context.patient).toBeDefined();
    expect(ecgFactsOf(runtime.snapshot()).ecg1Valid).toBe(false);
  });

  it("D3-ECG-041 D3-ECG-045 while the main screen shows the QRS detector reports the QRS complexes of the server rhythm: the HR, the heart and tone-qrs follow", () => {
    const { runtime, clock, sound, setPatient } = start();
    setPatient(cabledPatient());
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(4000);
    clock.advanceBy(20_000);
    expect(ecgFactsOf(runtime.snapshot())).toMatchObject({ ecg1Valid: true, hr: 60 });
    expect(sound.plays.filter((play) => play.id === "tone-qrs").length).toBeGreaterThan(15);
  });

  it("D3-ECG-043 a rhythm without QRS events (asystole) gives no HR at the runtime", () => {
    const { runtime, clock, setPatient } = start();
    setPatient(
      patientWith({ rhythm: ASYSTOLE, attachments: { ecgLeads: { set: "limb3", off: [] } } }),
    );
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(25_000);
    expect(ecgFactsOf(runtime.snapshot()).hr).toBeUndefined();
  });

  it("D3-ECG-041 the detector runs only while the main screen shows: no QRS while the device is off, and none after the switch-off", () => {
    const { runtime, clock, sound, setPatient } = start();
    setPatient(cabledPatient());
    clock.advanceBy(10_000);
    expect(sound.plays.filter((play) => play.id === "tone-qrs")).toHaveLength(0);
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(10_000);
    const count = sound.plays.filter((play) => play.id === "tone-qrs").length;
    expect(count).toBeGreaterThan(0);
    runtime.send({ type: "modeKnob.turn", position: "off" });
    clock.advanceBy(30_000);
    expect(sound.plays.filter((play) => play.id === "tone-qrs")).toHaveLength(count);
  });

  it("D3-ECG-050 a patient snapshot that changes the cable while the device runs is seen at once: the lead-off condition rises", () => {
    const { runtime, clock, setPatient } = start();
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(4000);
    setPatient(cabledPatient());
    expect(ecgFactsOf(runtime.snapshot()).ecg1Valid).toBe(true);
    setPatient(patientWith({ attachments: { ecgLeads: { set: "limb3", off: ["RA"] } } }));
    expect(ecgFactsOf(runtime.snapshot())).toMatchObject({
      ecg1Valid: false,
      leadOff: "ecgRaLeadOff",
    });
  });

  it("D3-SND-014 a stopped runtime requests no more tones: dispose stops the detector", () => {
    const { runtime, clock, sound, setPatient } = start();
    setPatient(cabledPatient());
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(8000);
    runtime.dispose();
    const count = sound.plays.length;
    clock.advanceBy(10_000);
    expect(sound.plays).toHaveLength(count);
  });
});
