import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { createTestHost } from "./host.test-support.js";
import { monitorViewOf } from "./machine/index.js";
import { monitoredPatient } from "./monitoring/patient.test-support.js";
import { createMonitorB8Runtime } from "./runtime.js";

import type { TestHost } from "./host.test-support.js";
import type { MonitorB8Runtime, MonitorB8RuntimeOptions } from "./runtime.js";

const runtimes: MonitorB8Runtime[] = [];

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

function profile(
  beatVolume: number,
  beatSource: "primaryHr" | "ecg" | "pleth" = "primaryHr",
): MonitorB8SetupProfile {
  return {
    ...monitorB8FactoryProfile,
    ecg: { ...monitorB8FactoryProfile.ecg, beatVolume, beatSource },
    simulation: { ...monitorB8FactoryProfile.simulation, startMode: "instant" },
  };
}

/** A running device and the host behind it. */
interface Started {
  readonly host: TestHost;
  readonly runtime: MonitorB8Runtime;
}

function start(setup: MonitorB8SetupProfile, options: MonitorB8RuntimeOptions = {}): Started {
  const host = createTestHost(setup);
  host.setPatient(monitoredPatient());
  const runtime = createMonitorB8Runtime(host.context, { wallClock: host.wallClock, ...options });
  runtimes.push(runtime);
  runtime.send({ type: "press.power" });
  return { host, runtime };
}

function tones(host: TestHost): readonly string[] {
  return host.audio.calls.flatMap((call) => (call.type === "playTone" ? [call.definition.id] : []));
}

describe("MonitorB8 runtime: the patient reaches the channels", () => {
  it("B8-ECG-021 B8-ECG-022 the QRS complexes of the server rhythm give the HR 5 s after the switch-on, and the snapshot reaches the machine", () => {
    const { host, runtime } = start(profile(0));
    expect(runtime.snapshot().context.patient).toBeDefined();
    host.clock.advanceBy(4900);
    expect(monitorViewOf(runtime.snapshot().context).hr.value).toBeUndefined();
    host.clock.advanceBy(3000);
    expect(monitorViewOf(runtime.snapshot().context).hr).toMatchObject({
      value: 60,
      source: "ecg",
    });
  });

  it("B8-SPO-007 B8-ECG-031 pleth pulses 200 ms after the QRS give the pulse tone once SpO2 has a value", () => {
    const { host } = start(profile(5, "pleth"), { soundStatus: () => "verified" });
    host.clock.advanceBy(7000);
    expect(tones(host).filter((id) => id === "tone-pulse")).toEqual([]);
    host.clock.advanceBy(4000);
    expect(tones(host).filter((id) => id === "tone-pulse").length).toBeGreaterThanOrEqual(2);
    expect(tones(host).filter((id) => id === "tone-beat")).toEqual([]);
  });

  it("B8-ECG-031 B8-SND-010 each QRS plays tone-beat while the status of the tone allows it, at the gain of the volume", () => {
    const { host } = start(profile(5), { soundStatus: () => "verified" });
    host.clock.advanceBy(10_000);
    const beats = host.audio.calls.flatMap((call) =>
      call.type === "playTone" && call.definition.id === "tone-beat" ? [call.definition] : [],
    );
    expect(beats.length).toBeGreaterThanOrEqual(8);
    expect(beats.every((tone) => tone.gain === 0.5)).toBe(true);
  });

  it("B8-SND-002 B8-ECG-031 the beat and pulse tones are planned and nothing reaches the audio service while they are unsure", () => {
    const { host, runtime } = start(profile(5));
    host.clock.advanceBy(20_000);
    expect(runtime.snapshot().context.monitoring.ecg.beating).toBe(true);
    expect(tones(host).filter((id) => id === "tone-beat" || id === "tone-pulse")).toEqual([]);
    expect(
      host.audio.calls.filter(
        (call) => call.type === "playTone" && call.definition.id !== "tone-startup",
      ),
    ).toEqual([]);
  });

  it("B8-CO2-003 B8-CO2-004 the breath detector gives the values after the calibration", () => {
    const { host, runtime } = start(profile(0));
    host.clock.advanceBy(19_000);
    expect(monitorViewOf(runtime.snapshot().context).co2.rr).toBeUndefined();
    host.clock.advanceBy(8000);
    expect(monitorViewOf(runtime.snapshot().context).co2).toMatchObject({
      rr: 12,
      etco2: 38,
      fi: 0,
    });
  });

  it("B8-SPO-011 a new snapshot of the server takes effect in the frame it arrives", () => {
    const { host, runtime } = start(profile(0));
    host.clock.advanceBy(10_000);
    expect(monitorViewOf(runtime.snapshot().context).spo2.value).toBe(97);
    host.setPatient(monitoredPatient({ attachments: { spo2Probe: false } }));
    expect(monitorViewOf(runtime.snapshot().context).spo2.message).toBe("probeOff");
  });

  it("B8-PWR-006 the detectors stop with the switch-off: no timer of the channels stays", () => {
    const { host, runtime } = start(profile(0));
    host.clock.advanceBy(2000);
    runtime.send({ type: "press.power" });
    runtime.send({ type: "press.power" });
    expect(runtime.snapshot().matches("standby")).toBe(true);
    expect(host.clock.pendingTimerCount()).toBe(0);
  });
});
