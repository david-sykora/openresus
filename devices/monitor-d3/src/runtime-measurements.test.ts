import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { alarmPresentationOf } from "./machine/alarm-view.js";
import { co2FactsOf, spo2FactsOf } from "./machine/measurement-selectors.js";
import { sensorPatient } from "./machine/monitoring.test-support.js";
import { createMonitorD3Runtime } from "./runtime.js";
import { createRecordingSoundPort } from "./sound/sound-port.test-support.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorD3Runtime } from "./runtime.js";
import type { RecordingSoundPort } from "./sound/sound-port.test-support.js";

const runtimes: MonitorD3Runtime[] = [];

/** A test host with the device running on it, mains on and the alarm switches of a test. */
interface Started extends TestHost {
  readonly runtime: MonitorD3Runtime;
  readonly sound: RecordingSoundPort;
}

/** The HR and PR alarm switches of the profile of a test. */
interface Switches {
  readonly hr: boolean;
  readonly pr: boolean;
}

function start(switches: Switches): Started {
  const setup: MonitorD3SetupProfile = {
    ...monitorD3FactoryProfile,
    simulation: { ...monitorD3FactoryProfile.simulation, mains: true },
    alarms: {
      ...monitorD3FactoryProfile.alarms,
      hr: { ...monitorD3FactoryProfile.alarms.hr, enabled: switches.hr },
      pr: { ...monitorD3FactoryProfile.alarms.pr, enabled: switches.pr },
    },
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

describe("MonitorD3 runtime: SpO2 and CO2 from the patient", () => {
  it("D3-SPO-003 D3-CO2-004 while the main screen shows the probe and the sampling line give the values on their own: SpO2 and PR after 9 s, EtCO2 and awRR after the zeroing and the first breath", () => {
    const { runtime, clock, setPatient } = start({ hr: true, pr: true });
    setPatient(sensorPatient());
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(14_000);
    expect(spo2FactsOf(runtime.snapshot())).toMatchObject({ spo2: 97, pr: 60 });
    expect(co2FactsOf(runtime.snapshot())).toMatchObject({ etco2: undefined, measuring: false });
    clock.advanceBy(30_000);
    expect(co2FactsOf(runtime.snapshot())).toMatchObject({
      etco2: 38,
      awrr: 12,
      fi: 0,
      measuring: true,
    });
  });

  it("D3-CO2-007 a patient who stops breathing shows the zero values after Apnea Time without a breath", () => {
    const { runtime, clock, setPatient } = start({ hr: true, pr: true });
    setPatient(sensorPatient());
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(44_000);
    expect(co2FactsOf(runtime.snapshot()).etco2).toBe(38);
    setPatient(sensorPatient({ vitals: { rr: 0 } }));
    clock.advanceBy(26_000);
    expect(co2FactsOf(runtime.snapshot())).toMatchObject({ etco2: 0, awrr: 0, apnea: true });
  });

  it("D3-CO2-007 D3-CO2-013 D3-ALM-041 compressions without ventilation raise CO2 Apnea while EtCO2 shows the CO2 of the compressions", () => {
    const { runtime, clock, setPatient } = start({ hr: true, pr: true });
    const arrest = sensorPatient({
      vitals: { rr: 0, etco2: 16 },
      flags: { cprInProgress: true, cprQuality: 0.9, pulsePresent: false },
    });
    setPatient(arrest);
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(32_000);
    expect(co2FactsOf(runtime.snapshot())).toMatchObject({ etco2: 16, apnea: false });
    clock.advanceBy(20_000);
    expect(co2FactsOf(runtime.snapshot())).toMatchObject({ etco2: 16, awrr: 0, apnea: true });
    const { alarms } = alarmPresentationOf(runtime.snapshot(), clock.now());
    expect(alarms.map((alarm) => alarm.id)).toContain("co2Apnea");
  });

  it("D3-ECG-072 D3-SPO-012 with the PR alarm on and the HR alarm off the pleth pulses of the beats play tone-pulse at the displayed SpO2 and tone-qrs stays silent", () => {
    const { runtime, clock, sound, setPatient } = start({ hr: false, pr: true });
    setPatient(sensorPatient());
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(14_000);
    const early = sound.pulses.length;
    clock.advanceBy(20_000);
    expect(sound.pulses.length - early).toBeGreaterThanOrEqual(19);
    expect(sound.pulses.every((pulse) => pulse.spo2 === 97)).toBe(true);
    expect(sound.plays.filter((play) => play.id === "tone-qrs")).toHaveLength(0);
  });

  it("D3-ECG-072 with both alarms on only tone-qrs plays at the runtime", () => {
    const { runtime, clock, sound, setPatient } = start({ hr: true, pr: true });
    setPatient(sensorPatient());
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(30_000);
    expect(sound.pulses).toEqual([]);
    expect(sound.plays.filter((play) => play.id === "tone-qrs").length).toBeGreaterThan(15);
  });

  it("D3-ECG-248 the detectors run only while the main screen shows: no breath and no pulse while the device is off", () => {
    const { runtime, clock, sound, setPatient } = start({ hr: false, pr: true });
    setPatient(sensorPatient());
    clock.advanceBy(40_000);
    expect(sound.pulses).toEqual([]);
    expect(co2FactsOf(runtime.snapshot()).etco2).toBeUndefined();
    runtime.send({ type: "modeKnob.turn", position: "monitor" });
    clock.advanceBy(14_000);
    runtime.send({ type: "modeKnob.turn", position: "off" });
    clock.advanceBy(12_000);
    const count = sound.pulses.length;
    clock.advanceBy(30_000);
    expect(sound.pulses).toHaveLength(count);
  });
});
