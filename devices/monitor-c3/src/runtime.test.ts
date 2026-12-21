import { describe, expect, it } from "vitest";

import {
  TWELVE_LEAD_WINDOW_MS,
  TwelveLeadError,
  recordIdFrom,
} from "@openresus/device-sdk/twelve-lead";
import { createFakeWallClock, createSeededRng } from "@openresus/kernel";
import {
  DEVICE_STATUS_SCHEMAS,
  DeviceActionSchema,
  MONITOR_C3_SETUP_PROFILES,
  SetupProfileIdSchema,
  TwelveLeadAcquiredPayloadSchema,
  monitorC3FactoryProfile,
} from "@openresus/protocol";
import type { DeviceAction, PatientSnapshot } from "@openresus/protocol";

import { ECG12_ANALYSIS_MS, ECG12_READY_MS, ECG12_RNG_LABEL } from "./ecg12/index.js";
import { createTestHost } from "./host.test-support.js";
import { softkeyLineOf } from "./machine/index.js";
import {
  ASYSTOLE,
  VENTRICULAR_FIBRILLATION,
  monitoredPatient,
  patientWith,
} from "./monitoring/fixtures.test-support.js";
import { createMonitorC3Runtime, patientSeenByDevice } from "./runtime.js";
import { timeOfDayText } from "./screen/text-format.js";

import type { TestHost } from "./host.test-support.js";
import type { KeyName } from "./machine/index.js";
import type { SoundStatus } from "./sound/sound-status.js";

interface Rig {
  readonly host: TestHost;
  readonly runtime: ReturnType<typeof createMonitorC3Runtime>;
}

/** Every sound verified: the tests of the runtime do not depend on the statuses of the manifest (C3-SND-024 has its own tests). */
function allVerified(): SoundStatus {
  return "verified";
}

/** The wall clock time at which a test starts: 10:30:00 local time in the time zone of the tests. */
const WALL_START_MS = Date.UTC(2026, 0, 1, 9, 30, 0);

function rig(setup = monitorC3FactoryProfile): Rig {
  const host = createTestHost(setup);
  const wallClock = createFakeWallClock(host.clock, WALL_START_MS);
  return {
    host,
    runtime: createMonitorC3Runtime(host.context, { soundStatus: allVerified, wallClock }),
  };
}

describe("the runtime of MonitorC3", () => {
  it("C3-PWR-065 reports the switched-off status at once and a status the protocol schema accepts", () => {
    const { host, runtime } = rig();
    expect(host.statuses).toEqual([
      {
        powered: false,
        setupProfileId: "factory",
        batteries: { slot1: 100, slot2: 100, slot3: 100 },
        mains: false,
      },
    ]);
    expect(DEVICE_STATUS_SCHEMAS["monitor-c3"].safeParse(runtime.status()).success).toBe(true);
    runtime.dispose();
  });

  it("C3-CTL-015 starts no timer on the clock of the host while the device is off", () => {
    const { host, runtime } = rig();
    host.clock.advanceBy(60_000);
    expect(host.clock.pendingTimerCount()).toBe(0);
    runtime.dispose();
  });

  it("C3-SCR-098 ticks the screen every 100 ms of the injected clock while the device is on and stops the tick at the switch-off", () => {
    const { host, runtime } = rig();
    const first = runtime.tick();
    runtime.send({ type: "press.on" });
    host.clock.advanceBy(100);
    expect(runtime.tick()).toBe(100);
    host.clock.advanceBy(21_000);
    expect(runtime.tick()).toBe(21_100);
    runtime.send({ type: "press.on" });
    runtime.send({ type: "press.soft4" });
    host.clock.advanceBy(6000);
    expect(runtime.snapshot().matches("off")).toBe(true);
    expect(host.clock.pendingTimerCount()).toBe(0);
    expect(first).toBe(0);
    runtime.dispose();
  });

  it("C3-SCR-044 gives the machine the softkey labels of the monitoring mode from the hooks of the device", () => {
    const { host, runtime } = rig();
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    host.clock.advanceBy(21_100);
    expect(softkeyLineOf(runtime.snapshot()).labels.map((label) => label.kind)).toEqual([
      "text",
      "text",
      "text",
      "text",
      "text",
      "text",
      "blank",
    ]);
    runtime.dispose();
  });

  it("C3-PWR-007 C3-PWR-027 sends powerChanged on at the key press and off after the stop actions at the switch-off", () => {
    const { host, runtime } = rig();
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    expect(host.actions).toEqual([{ type: "powerChanged", on: true, at: 0 }]);
    host.clock.advanceBy(21_100);
    runtime.send({ type: "press.on" });
    runtime.send({ type: "press.soft4" });
    expect(host.actions.map((action) => action.type)).toEqual(["powerChanged", "powerChanged"]);
    expect(host.actions[1]).toMatchObject({ on: false, at: 21_100 });
    runtime.dispose();
  });

  it("C3-PWR-065 reports a changed status once and not an unchanged one: powered, mode and batteries", () => {
    const { host, runtime } = rig();
    runtime.send({ type: "press.aed" });
    expect(host.statuses.at(-1)).toMatchObject({ powered: true });
    const count = host.statuses.length;
    host.clock.advanceBy(3000);
    expect(host.statuses).toHaveLength(count);
    host.clock.advanceBy(14_000);
    expect(host.statuses.at(-1)).toMatchObject({ powered: true, mode: "aed" });
    host.pushCommand({ type: "setBattery", well: 2, levelPercent: "absent" });
    expect(host.statuses.at(-1)).toMatchObject({
      batteries: { slot1: 100, slot2: "absent", slot3: 100 },
    });
    runtime.dispose();
  });

  it("C3-PWR-064 subscribes to the commands of the server and maps battery and mains commands to the machine", () => {
    const { host, runtime } = rig();
    expect(host.commandSubscriptions()).toBe(1);
    host.pushCommand({ type: "setBattery", well: 1, levelPercent: 40 });
    host.pushCommand({ type: "setAuxPower", on: true });
    expect(runtime.snapshot().context.slots.slot1).toBe(40);
    expect(runtime.snapshot().context.mains).toBe(true);
    expect(runtime.status()).toMatchObject({ mains: true, batteries: { slot1: 40 } });
    runtime.dispose();
  });

  it("C3-SET-001 maps applySetupProfile to a pending profile named in the status", () => {
    const { host, runtime } = rig();
    const profile = MONITOR_C3_SETUP_PROFILES["aed-training"];
    expect(profile).toBeDefined();
    if (profile !== undefined) {
      host.pushCommand({
        type: "applySetupProfile",
        profileId: SetupProfileIdSchema.parse("aed-training"),
        profile,
      });
    }
    expect(runtime.status()).toMatchObject({
      setupProfileId: "factory",
      pendingSetupProfileId: "aed-training",
    });
    runtime.dispose();
  });

  it("C3-MAN-063 maps setTherapyCable to the machine, the cable kept also while the device is off", () => {
    const { host, runtime } = rig();
    expect(runtime.snapshot().context.therapyCableConnected).toBe(true);
    host.pushCommand({ type: "setTherapyCable", connected: false });
    expect(runtime.snapshot().context.therapyCableConnected).toBe(false);
    host.pushCommand({ type: "setTherapyCable", connected: true });
    expect(runtime.snapshot().context.therapyCableConnected).toBe(true);
    runtime.dispose();
  });

  it("C3-MAN-063 OQ-789 with the pads unplugged from the device curve field 1 falls back to lead II, and returns to the pads when they are plugged in", () => {
    const { host, runtime } = rig();
    host.setPatient(monitoredPatient({ attachments: { pads: true } }));
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    host.clock.advanceBy(21_100);
    const auto = (): string => runtime.snapshot().context.monitoring.ecg.auto;
    expect(auto()).toBe("de");
    host.pushCommand({ type: "setTherapyCable", connected: false });
    expect(auto()).toBe("ii");
    expect(runtime.snapshot().context.patient?.attachments.pads).toBe(false);
    host.pushCommand({ type: "setTherapyCable", connected: true });
    expect(runtime.snapshot().context.patient?.attachments.pads).toBe(true);
    expect(auto()).toBe("de");
    runtime.dispose();
  });

  it("C3-MAN-063 OQ-789 patientSeenByDevice keeps the snapshot while the cable is plugged in or the pads are off the patient", () => {
    const pads = monitoredPatient({ attachments: { pads: true } });
    expect(patientSeenByDevice(pads, true)).toBe(pads);
    expect(patientSeenByDevice(undefined, false)).toBeUndefined();
    const off = monitoredPatient({ attachments: { pads: false } });
    expect(patientSeenByDevice(off, false)).toBe(off);
    expect(patientSeenByDevice(pads, false)?.attachments.pads).toBe(false);
  });

  it("C3-ECG-036 C3-L12-018 a delivered AED shock reaches the signal history of the runtime with the time of its defibrillate action", () => {
    const { host, runtime } = rig();
    host.setPatient(
      monitoredPatient({
        attachments: { pads: true },
        rhythm: VENTRICULAR_FIBRILLATION,
        flags: { pulsePresent: false },
      }),
    );
    runtime.send({ type: "press.aed" });
    runtime.send({ type: "release.aed" });
    host.clock.advanceBy(17_600);
    runtime.send({ type: "press.analyse" });
    runtime.send({ type: "release.analyse" });
    host.clock.advanceBy(10_500);
    expect(runtime.signalHistory().freeze(host.clock.now() - 10_000).shockTimesMs).toEqual([]);
    runtime.send({ type: "press.shock" });
    host.clock.advanceBy(200);
    runtime.send({ type: "release.shock" });

    const [action] = host.actions.filter((entry) => entry.type === "defibrillate");
    const frozen = runtime.signalHistory().freeze(host.clock.now() - 9000);

    expect(frozen.shockTimesMs).toEqual([host.clock.now()]);
    expect(action).toMatchObject({ at: host.clock.now() });
    runtime.dispose();
  });

  it("C3-AED-085 AE53 maps setNextAnalysisOverride to the forced decision, kept also while the device is off", () => {
    const { host, runtime } = rig();
    host.pushCommand({ type: "setNextAnalysisOverride", decision: "shock" });
    expect(runtime.snapshot().context.decisionOverride).toBe("shock");
    host.pushCommand({ type: "setNextAnalysisOverride", decision: "auto" });
    expect(runtime.snapshot().context.decisionOverride).toBe("auto");
    runtime.dispose();
  });

  it("C3-AED-081 C3-AED-082 C3-AED-083 C3-PWR-065 the runtime sends analysisStarted, analysisDecided and defibrillate to the host, reports the AED energy in the status and plays the voice prompts through the audio service", () => {
    const { host, runtime } = rig();
    host.setPatient(
      monitoredPatient({
        attachments: { pads: true },
        rhythm: VENTRICULAR_FIBRILLATION,
        flags: { pulsePresent: false },
      }),
    );
    runtime.send({ type: "press.aed" });
    runtime.send({ type: "release.aed" });
    host.clock.advanceBy(17_000);
    expect(runtime.status()).toMatchObject({ mode: "aed", selectedEnergyJ: 200, shockCount: 0 });
    host.clock.advanceBy(600);
    runtime.send({ type: "press.analyse" });
    runtime.send({ type: "release.analyse" });
    const t0 = host.clock.now();
    host.clock.advanceBy(10_500);
    expect(runtime.snapshot().context.therapy.aed?.phase).toBe("deliverShock");
    runtime.send({ type: "press.shock" });
    host.clock.advanceBy(200);
    runtime.send({ type: "release.shock" });
    expect(host.actions.map((action) => action.type)).toEqual([
      "powerChanged",
      "analysisStarted",
      "analysisDecided",
      "defibrillate",
    ]);
    expect(host.actions.at(1)).toEqual({ type: "analysisStarted", at: t0 });
    expect(host.actions.at(2)).toEqual({
      type: "analysisDecided",
      decision: "shock",
      at: t0 + 8600,
    });
    expect(host.actions.at(3)).toEqual({
      type: "defibrillate",
      energyJ: 200,
      synchronized: false,
      shockNumber: 1,
      at: t0 + 10_700,
    });
    expect(runtime.status()).toMatchObject({ mode: "aed", selectedEnergyJ: 200, shockCount: 1 });
    expect(DEVICE_STATUS_SCHEMAS["monitor-c3"].safeParse(runtime.status()).success).toBe(true);
    expect(host.audio.calls.filter((call) => call.type === "playSample")).toHaveLength(2);
    expect(runtime.eventLog().map((line) => line.text)).toEqual([
      "Defibrillator activated (AED)",
      "ECG analysis started",
      "ECG analysis result: Shock recommended",
      "Shock 200 J (200 J), 75 Ohm (AED)",
    ]);
    runtime.dispose();
  });

  it("C3-NBP-022 maps setNextNibpFailure and failNibpNow to the machine, the armed failure also while the device is off", () => {
    const { host, runtime } = rig();
    host.pushCommand({ type: "setNextNibpFailure", kind: "timeOut" });
    expect(runtime.snapshot().context.nibpNextFailure).toBe("timeOut");
    host.pushCommand({ type: "setNextNibpFailure", kind: null });
    expect(runtime.snapshot().context.nibpNextFailure).toBeUndefined();
    host.pushCommand({ type: "failNibpNow", kind: "motion" });
    expect(host.actions).toEqual([]);
    runtime.dispose();
  });

  it("C3-NBP-021 C3-NBP-022 sends nibpMeasured and nibpFailed, reports the status nibp and keeps the line NIBP result in the event log", () => {
    const { host, runtime } = rig();
    host.setPatient(
      patientWith({ attachments: { nibpCuff: true }, vitals: { systolic: 123, diastolic: 83 } }),
    );
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    host.clock.advanceBy(21_100);
    runtime.send({ type: "press.soft6" });
    runtime.send({ type: "press.soft6" });
    expect(runtime.status()).toMatchObject({ nibp: { measuring: true, intervalMin: null } });
    expect(DEVICE_STATUS_SCHEMAS["monitor-c3"].safeParse(runtime.status()).success).toBe(true);
    host.clock.advanceBy(36_725);
    expect(host.actions.at(-1)).toEqual({
      type: "nibpMeasured",
      systolic: 123,
      diastolic: 83,
      mean: 96,
      at: 57_825,
    });
    expect(runtime.eventLog()).toEqual([{ text: "NIBP result: 123/83 (96) mmHg", atMs: 57_825 }]);
    expect(runtime.status()).toMatchObject({ nibp: { measuring: false } });
    host.pushCommand({ type: "setNextNibpFailure", kind: "weakPulse" });
    host.clock.advanceBy(5000);
    runtime.send({ type: "press.soft6" });
    host.clock.advanceBy(30_788);
    expect(host.actions.at(-1)).toMatchObject({ type: "nibpFailed", kind: "weakPulse" });
    expect(runtime.eventLog()).toHaveLength(1);
    runtime.dispose();
  });

  it("C3-NBP-022 fails a running measurement with failNibpNow", () => {
    const { host, runtime } = rig();
    host.setPatient(patientWith({ attachments: { nibpCuff: true } }));
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    host.clock.advanceBy(21_100);
    runtime.send({ type: "press.soft6" });
    runtime.send({ type: "press.soft6" });
    host.clock.advanceBy(3000);
    host.pushCommand({ type: "failNibpNow", kind: "airLeak" });
    expect(host.actions.at(-1)).toMatchObject({ type: "nibpFailed", kind: "airLeak" });
    expect(runtime.status()).toMatchObject({ nibp: { measuring: false } });
    runtime.dispose();
  });

  it("C3-PWR-027 C3-NBP-021 a switch-off ends a running measurement without a device action and the next switch-on clears the event log", () => {
    const { host, runtime } = rig();
    host.setPatient(patientWith({ attachments: { nibpCuff: true } }));
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    host.clock.advanceBy(21_100);
    runtime.send({ type: "press.soft6" });
    runtime.send({ type: "press.soft6" });
    host.clock.advanceBy(36_725);
    expect(runtime.eventLog()).toHaveLength(1);
    host.clock.advanceBy(5000);
    runtime.send({ type: "press.soft6" });
    host.clock.advanceBy(5000);
    expect(runtime.status()).toMatchObject({ nibp: { measuring: true } });
    runtime.send({ type: "press.on" });
    runtime.send({ type: "press.soft4" });
    host.clock.advanceBy(6000);
    expect(runtime.snapshot().matches("off")).toBe(true);
    expect(host.actions.map((action) => action.type)).toEqual([
      "powerChanged",
      "nibpMeasured",
      "powerChanged",
    ]);
    expect(host.clock.pendingTimerCount()).toBe(0);
    runtime.send({ type: "press.on" });
    expect(runtime.eventLog()).toEqual([]);
    runtime.dispose();
  });

  it("C3-SND-005 C3-SND-001 plays the start-up tone through the audio service of the host, which the host unlocks", () => {
    const { host, runtime } = rig();
    runtime.send({ type: "press.on" });
    host.clock.advanceBy(21_100 + 1400);
    const tones = host.audio.calls.filter((call) => call.type === "playTone");
    expect(tones).toHaveLength(1);
    expect(tones[0]).toMatchObject({ definition: { id: "tone-startup", gain: 1 } });
    expect(host.audio.isUnlocked).toBe(false);
    runtime.dispose();
  });

  it("C3-SND-022 plays a voice prompt of the pack of the language of the setup, English where the pack has none", () => {
    const { host, runtime } = rig({ ...monitorC3FactoryProfile, system: { language: "cs" } });
    runtime.send({ type: "press.aed" });
    host.clock.advanceBy(17_000);
    runtime.send({ type: "sound.voice", id: "voice-press-analyse", delayMs: 0 });
    const samples = host.audio.calls.filter((call) => call.type === "playSample");
    expect(samples).toHaveLength(1);
    runtime.dispose();
  });

  it("C3-SND-024 plays no start-up tone (unsure in the manifest) but the verified prompt, and the timers of the machine run as before", () => {
    const host = createTestHost(monitorC3FactoryProfile);
    const runtime = createMonitorC3Runtime(host.context);
    runtime.send({ type: "press.aed" });
    host.clock.advanceBy(17_000 + 1400);
    runtime.send({ type: "sound.voice", id: "voice-press-analyse", delayMs: 0 });
    expect(host.audio.calls.filter((call) => call.type === "playTone")).toEqual([]);
    expect(host.audio.calls.filter((call) => call.type === "playSample")).toHaveLength(1);
    expect(runtime.status()).toMatchObject({ powered: true, mode: "aed" });
    runtime.dispose();
  });

  it("C3-ECG-017 gives the machine the patient snapshot while the device is off and starts no detector timer then", () => {
    const { host, runtime } = rig();
    host.setPatient(monitoredPatient());
    expect(runtime.snapshot().context.patient?.attachments.ecgLeads.set).toBe("limb5");
    host.clock.advanceBy(10_000);
    expect(host.clock.pendingTimerCount()).toBe(0);
    runtime.dispose();
  });

  it("C3-ECG-017 C3-ECG-018 sends the QRS complexes of the server rhythm while the device is on: the HR shows 60 five seconds after the lead is valid", () => {
    const { host, runtime } = rig();
    host.setPatient(monitoredPatient());
    runtime.send({ type: "press.on" });
    host.clock.advanceBy(21_100);
    expect(runtime.snapshot().context.monitoring.ecg.hrState).toBe("pending");
    host.clock.advanceBy(4999);
    expect(runtime.snapshot().context.monitoring.ecg.hrState).toBe("pending");
    host.clock.advanceBy(1);
    expect(runtime.snapshot().context.monitoring.ecg).toMatchObject({ hrState: "value", hr: 60 });
    runtime.dispose();
  });

  it("C3-SPO-010 C3-CO2-003 sends the pleth pulses and the end of the exhalations: the CO2 value shows after the first breath", () => {
    const { host, runtime } = rig();
    host.setPatient(monitoredPatient({ vitals: { rr: 12, etco2: 40 } }));
    runtime.send({ type: "press.on" });
    host.clock.advanceBy(21_100 + 15_000);
    expect(runtime.snapshot().context.monitoring.co2.value).toBe(40);
    expect(runtime.snapshot().context.monitoring.spo2.phase).toBe("measuring");
    runtime.dispose();
  });

  it("C3-ECG-003 follows the snapshots of the host: the cable taken off after switch-on shows its text", () => {
    const { host, runtime } = rig();
    host.setPatient(monitoredPatient());
    runtime.send({ type: "press.on" });
    host.clock.advanceBy(25_000);
    host.setPatient(patientWith());
    host.clock.advanceBy(1000);
    expect(runtime.snapshot().context.messages.technical.map((entry) => entry.key)).toContain(
      "ecgCable4Loose",
    );
    runtime.dispose();
  });

  it("stops the commands, the machine and the clock timers when the device is disposed", () => {
    const { host, runtime } = rig();
    runtime.send({ type: "press.on" });
    runtime.dispose();
    host.pushCommand({ type: "setBattery", well: 1, levelPercent: 0 });
    expect(host.clock.pendingTimerCount()).toBe(0);
    expect(runtime.snapshot().context.slots.slot1).toBe(100);
  });
});

describe("the pacer in the runtime", () => {
  /** A device in pacer mode with the placement picture closed and a patient who is in asystole. */
  function pacingRig(captured: boolean): Rig {
    const made = rig();
    made.host.setPatient(
      monitoredPatient({
        attachments: { pads: true },
        rhythm: ASYSTOLE,
        flags: { pulsePresent: true, pacingCaptured: captured },
      }),
    );
    made.runtime.send({ type: "press.on" });
    made.runtime.send({ type: "release.on" });
    made.host.clock.advanceBy(21_100);
    return made;
  }

  function tap(made: Rig, key: "pacer" | "soft3" | "soft4" | "soft5" | "soft7" | "monitor"): void {
    made.runtime.send({ type: `press.${key}` });
    made.runtime.send({ type: `release.${key}` });
  }

  /** FIX at 60 /min and 10 mA, started now. */
  function startFix(made: Rig): void {
    tap(made, "pacer");
    tap(made, "soft4");
    tap(made, "soft4");
    tap(made, "soft3");
    tap(made, "soft5");
    made.runtime.send({ type: "dial.rotate", delta: -1 });
    made.runtime.send({ type: "dial.rotate", delta: -1 });
    tap(made, "soft7");
    tap(made, "soft3");
    made.runtime.send({ type: "dial.rotate", delta: 1 });
    tap(made, "soft7");
  }

  it("C3-PAC-096 C3-PAC-097 C3-PAC-098 sends pacingChanged to the host with the set values and the session time, and the action is valid for the protocol", () => {
    const made = pacingRig(false);
    tap(made, "pacer");
    tap(made, "soft4");
    tap(made, "soft3");
    made.runtime.send({ type: "dial.rotate", delta: 1 });
    const action = made.host.actions.at(-1);
    expect(action).toEqual({
      type: "pacingChanged",
      on: true,
      rateBpm: 70,
      currentMa: 10,
      mode: "demand",
      paused: false,
      overdrive: false,
      at: 21_100,
    });
    expect(DeviceActionSchema.safeParse(action).success).toBe(true);
    made.runtime.dispose();
  });

  it("C3-PAC-097 C3-PAC-099 reports the pacer in the status and the status the schema accepts, also for the stopped pause", () => {
    const made = pacingRig(false);
    tap(made, "pacer");
    tap(made, "soft4");
    tap(made, "soft3");
    made.runtime.send({ type: "dial.rotate", delta: 1 });
    expect(made.runtime.status().pacer).toEqual({
      on: true,
      rateBpm: 70,
      currentMa: 10,
      mode: "demand",
      overdrive: false,
      paused: false,
    });
    made.host.setPatient(monitoredPatient({ attachments: { pads: false }, rhythm: ASYSTOLE }));
    expect(made.runtime.status().pacer).toMatchObject({ paused: true, pauseKind: "stopped" });
    expect(DEVICE_STATUS_SCHEMAS["monitor-c3"].safeParse(made.runtime.status()).success).toBe(true);
    made.runtime.dispose();
  });

  it("C3-PAC-038 C3-PAC-039 C3-PAC-088 the detector senses the paced complexes of capturing pulses: in asystole the HR follows the set frequency", () => {
    const made = pacingRig(true);
    startFix(made);
    expect(made.runtime.snapshot().context.pacer).toMatchObject({ mode: "fix", frequency: 60 });
    made.host.clock.advanceBy(20_000);
    expect(made.runtime.snapshot().context.monitoring.ecg.hr).toBe(60);
    expect(made.runtime.snapshot().context.pacer.pulses.every((pulse) => pulse.captured)).toBe(
      true,
    );
    made.runtime.dispose();
  });

  it("C3-PAC-038 without capture the pulses sense nothing: asystole gives no HR", () => {
    const made = pacingRig(false);
    startFix(made);
    made.host.clock.advanceBy(20_000);
    expect(made.runtime.snapshot().context.monitoring.ecg.hr).toBeUndefined();
    expect(made.runtime.snapshot().context.pacer.pulses.length).toBeGreaterThan(10);
    made.runtime.dispose();
  });

  it("C3-PAC-101 C3-PWR-027 the switch-off sends pacingChanged on false before powerChanged on false and stops the pulse timer", () => {
    const made = pacingRig(false);
    startFix(made);
    made.host.clock.advanceBy(3000);
    made.runtime.send({ type: "press.on" });
    made.runtime.send({ type: "press.soft4" });
    made.host.clock.advanceBy(6000);
    expect(made.host.actions.map((action) => action.type).slice(-2)).toEqual([
      "pacingChanged",
      "powerChanged",
    ]);
    expect(made.host.clock.pendingTimerCount()).toBe(0);
    made.runtime.dispose();
  });

  it("C3-PAC-075 the lines of the pacer reach the event log", () => {
    const made = pacingRig(false);
    startFix(made);
    tap(made, "monitor");
    expect(made.runtime.eventLog().map((line) => line.text)).toEqual([
      "Pacer mode activated",
      "Pacer mode FIX selected",
      "Pacer frequency 60/min selected",
      "Pacer intensity 10 mA selected",
      "Pacer mode deactivated",
    ]);
    made.runtime.dispose();
  });
});

describe("the 12-lead ECG records of the runtime", () => {
  const BOOT_MS = 21_100;

  /** The patient on the 6-pole cable. */
  function cabled(flags: Partial<PatientSnapshot["flags"]> = {}): PatientSnapshot {
    return monitoredPatient({ attachments: { ecgLeads: { set: "twelveLead", off: [] } }, flags });
  }

  function tap(made: Rig, key: KeyName): void {
    made.runtime.send({ type: `press.${key}` });
    made.runtime.send({ type: `release.${key}` });
  }

  /** A device that is switched on with a patient on the 6-pole cable. */
  function deviceOn(patient: PatientSnapshot | null = cabled()): Rig {
    const made = rig();
    if (patient !== null) {
      made.host.setPatient(patient);
    }
    tap(made, "on");
    made.host.clock.advanceBy(BOOT_MS + 2000);
    return made;
  }

  /** `D-ECG`, 10 s, `Start`. */
  function toDialog(made: Rig): void {
    tap(made, "soft5");
    made.host.clock.advanceBy(ECG12_READY_MS);
    tap(made, "soft6");
  }

  /** `OK` and the 2.5 s of the analysis. */
  function finish(made: Rig): void {
    tap(made, "soft6");
    made.host.clock.advanceBy(ECG12_ANALYSIS_MS);
  }

  function acquired(made: Rig): readonly DeviceAction[] {
    return made.host.actions.filter((action) => action.type === "twelveLeadAcquired");
  }

  it("C3-L12-026 C3-L12-018 Start freezes the window at once; it survives 120 s in the dialog while the history moves on", () => {
    const made = deviceOn();
    tap(made, "soft5");
    made.host.clock.advanceBy(ECG12_READY_MS);
    const pressMs = made.host.clock.now();
    expect(made.runtime.ecg12Window()).toBeUndefined();

    tap(made, "soft6");
    const pending = made.runtime.ecg12Window();

    expect(pending?.windowStartMs).toBe(pressMs - TWELVE_LEAD_WINDOW_MS);
    expect(pending?.signal.segments.at(0)?.fromMs).toBe(pressMs - TWELVE_LEAD_WINDOW_MS);
    expect(pending?.signal.segments.at(-1)?.toMs).toBe(pressMs);
    for (let second = 0; second < 120; second += 10) {
      made.host.clock.advanceBy(10_000);
      made.host.setPatient(cabled({ motion: second % 20 === 0 }));
    }
    expect(() => made.runtime.signalHistory().freeze(pressMs - TWELVE_LEAD_WINDOW_MS)).toThrow(
      TwelveLeadError,
    );
    expect(made.runtime.ecg12Window()).toBe(pending);
    finish(made);
    expect(made.runtime.twelveLead.records().at(0)?.signal).toBe(pending?.signal);
    expect(made.runtime.twelveLead.records().at(0)?.windowStartMs).toBe(
      pressMs - TWELVE_LEAD_WINDOW_MS,
    );
    made.runtime.dispose();
  });

  it("C3-L12-032 C3-L12-034 C3-L12-052 one record per completed 12-lead ECG with the id, the instance, the window, the time of day, age and sex and the frozen signal", () => {
    const made = deviceOn();
    toDialog(made);
    const windowStartMs = made.runtime.ecg12Window()?.windowStartMs;
    // Sex: press to edit, one detent gives Male, press ends the edit; Age: the next row, press, two detents give 50 and 51, press.
    const dial = (event: "dial.press" | "rotate"): void => {
      made.runtime.send(event === "rotate" ? { type: "dial.rotate", delta: 1 } : { type: event });
    };
    for (const event of ["dial.press", "rotate", "dial.press", "rotate"] as const) {
      dial(event);
    }
    for (const event of ["dial.press", "rotate", "rotate", "dial.press"] as const) {
      dial(event);
    }
    expect(made.runtime.twelveLead.records()).toEqual([]);

    finish(made);

    const [record, ...rest] = made.runtime.twelveLead.records();
    expect(rest).toEqual([]);
    expect(record).toMatchObject({
      deviceInstanceId: made.host.context.deviceInstanceId,
      deviceId: "monitor-c3",
      windowStartMs,
      windowMs: TWELVE_LEAD_WINDOW_MS,
      acquiredAtMs: made.host.clock.now(),
      acquiredClockText: timeOfDayText(WALL_START_MS + made.host.clock.now()),
      ageYears: 51,
      ageDefaulted: false,
      sex: "male",
      sexDefaulted: false,
    });
    expect(record?.signal).toMatchObject({ mainsHz: 50, leadsOff: [] });
    expect(record?.id).toBe(recordIdFrom(createSeededRng(1).fork(ECG12_RNG_LABEL)));
    made.runtime.dispose();
  });

  it("C3-L12-042 C3-L12-032 the view gets only the record and its history: the fields of TL-01 and the segments, pulses, shocks, lead-off intervals and overlay values, no interpretation, measurement or ST value", () => {
    const made = deviceOn();
    toDialog(made);
    finish(made);

    const record = made.runtime.twelveLead.records().at(0);

    expect(Object.keys(record ?? {}).sort()).toEqual([
      "acquiredAtMs",
      "acquiredClockText",
      "ageDefaulted",
      "ageYears",
      "deviceId",
      "deviceInstanceId",
      "id",
      "sex",
      "sexDefaulted",
      "signal",
      "windowMs",
      "windowStartMs",
    ]);
    expect(Object.keys(record?.signal ?? {}).sort()).toEqual([
      "cprRateCpm",
      "leadsOff",
      "mainsAmplitudeMv",
      "mainsHz",
      "motionIntensity",
      "pulses",
      "segments",
      "shockTimesMs",
    ]);
    made.runtime.dispose();
  });

  it("C3-L12-043 C3-L12-044 twelveLeadAcquired goes out exactly once, with the values of the record, and the protocol schema accepts it; no log entry", () => {
    const made = deviceOn();
    toDialog(made);
    finish(made);

    const [action, ...rest] = acquired(made);
    const record = made.runtime.twelveLead.records().at(0);

    expect(rest).toEqual([]);
    const { type, ...payload } = action ?? { type: "none" };
    expect(type).toBe("twelveLeadAcquired");
    expect(TwelveLeadAcquiredPayloadSchema.parse(payload)).toEqual({
      reportId: record?.id,
      at: record?.acquiredAtMs,
      windowStartMs: record?.windowStartMs,
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
    });
    expect(DeviceActionSchema.safeParse(action).success).toBe(true);
    expect(made.runtime.eventLog()).toEqual([]);
    made.host.clock.advanceBy(60_000);
    expect(acquired(made)).toHaveLength(1);
    made.runtime.dispose();
  });

  it("C3-TX-003 C3-TX-006 the saved window stays while the destination dialog is open and after Cancel and Send", () => {
    const made = deviceOn();
    toDialog(made);
    tap(made, "soft6");
    made.host.clock.advanceBy(ECG12_ANALYSIS_MS);
    const saved = made.runtime.ecg12Window();
    expect(saved).toBeDefined();

    tap(made, "soft4");
    expect(made.runtime.snapshot().context.ecg12.phase).toBe("destination.select");
    expect(made.runtime.ecg12Window()).toBe(saved);
    tap(made, "soft5");
    expect(made.runtime.ecg12Window()).toBe(saved);
    tap(made, "soft4");
    tap(made, "soft6");
    made.host.clock.advanceBy(10_000);
    expect(made.runtime.ecg12Window()).toBe(saved);
    made.runtime.dispose();
  });

  it("C3-L12-033 C3-L12-052 a 12-lead ECG left early or switched off adds no record, sends nothing and leaves no window", () => {
    const made = deviceOn();
    toDialog(made);
    expect(made.runtime.ecg12Window()).toBeDefined();
    tap(made, "monitor");
    expect(made.runtime.ecg12Window()).toBeUndefined();

    toDialog(made);
    tap(made, "soft6");
    made.host.clock.advanceBy(ECG12_ANALYSIS_MS - 1);
    tap(made, "home");
    made.host.clock.advanceBy(60_000);

    toDialog(made);
    made.runtime.send({ type: "press.on" });
    made.runtime.send({ type: "press.soft4" });
    made.host.clock.advanceBy(6000);
    expect(made.runtime.snapshot().matches("off")).toBe(true);
    expect(made.runtime.ecg12Window()).toBeUndefined();
    made.host.clock.advanceBy(60_000);

    expect(made.runtime.twelveLead.records()).toEqual([]);
    expect(acquired(made)).toEqual([]);
    expect(made.runtime.twelveLead.openRequest()).toBeUndefined();
    made.runtime.dispose();
  });

  it("C3-L12-037 the window is gone with Cont. and the new Start freezes a new one; the list grows with each 12-lead ECG and keeps the records across a switch-off", () => {
    const made = deviceOn();
    toDialog(made);
    const first = made.runtime.ecg12Window();
    finish(made);
    expect(made.runtime.ecg12Window()).toBe(first);

    tap(made, "soft3");
    expect(made.runtime.ecg12Window()).toBeUndefined();
    made.host.clock.advanceBy(ECG12_READY_MS);
    tap(made, "soft6");
    const second = made.runtime.ecg12Window();
    expect(second).toBeDefined();
    expect(second).not.toBe(first);
    finish(made);

    const records = made.runtime.twelveLead.records();
    expect(records).toHaveLength(2);
    expect(records.map((record) => record.windowStartMs)).toEqual([
      first?.windowStartMs,
      second?.windowStartMs,
    ]);
    expect(new Set(records.map((record) => record.id)).size).toBe(2);
    expect(acquired(made)).toHaveLength(2);

    made.runtime.send({ type: "press.on" });
    made.runtime.send({ type: "press.soft4" });
    made.host.clock.advanceBy(6000);
    expect(made.runtime.twelveLead.records()).toBe(records);
    made.runtime.dispose();
  });

  it("C3-L12-040 TL-12 Print publishes the request with the record id; seq counts from 1 and changes with every press; nothing is sent", () => {
    const made = deviceOn();
    toDialog(made);
    finish(made);
    const actions = made.host.actions.length;
    expect(made.runtime.twelveLead.openRequest()).toBeUndefined();
    const id = made.runtime.twelveLead.records().at(0)?.id;

    tap(made, "soft5");
    expect(made.runtime.twelveLead.openRequest()).toEqual({ recordId: id, seq: 1 });
    tap(made, "soft5");
    expect(made.runtime.twelveLead.openRequest()).toEqual({ recordId: id, seq: 2 });

    expect(made.host.actions).toHaveLength(actions);
    expect(made.runtime.snapshot().context.ecg12.phase).toBe("measured");
    made.runtime.dispose();
  });

  it("OQ-845 C3-L12-026 the first snapshot came less than 10 s before Start: the window starts at the start of the history, still 10 s long, and the record and the action carry that start", () => {
    const made = deviceOn(null);
    tap(made, "soft5");
    made.host.clock.advanceBy(3000);
    made.host.setPatient(cabled());
    const coveredFromMs = made.host.clock.now();
    made.host.clock.advanceBy(ECG12_READY_MS - 3000);
    const pressMs = made.host.clock.now();

    tap(made, "soft6");
    finish(made);

    const record = made.runtime.twelveLead.records().at(0);
    expect(pressMs - TWELVE_LEAD_WINDOW_MS).toBeLessThan(coveredFromMs);
    expect(record?.windowStartMs).toBe(coveredFromMs);
    expect(record?.signal.segments.at(0)?.fromMs).toBe(coveredFromMs);
    expect(record?.signal.segments.at(-1)?.toMs).toBe(coveredFromMs + TWELVE_LEAD_WINDOW_MS);
    expect(acquired(made).at(0)).toMatchObject({ windowStartMs: coveredFromMs });
    made.runtime.dispose();
  });

  it("OQ-845 with nothing covered there is no window: the dialog, the analysis and the measured state run as usual, but no record, no action and no request", () => {
    const made = deviceOn(null);
    toDialog(made);
    expect(made.runtime.ecg12Window()).toBeUndefined();
    expect(made.runtime.snapshot().context.ecg12.phase).toBe("patientData.select");

    finish(made);

    expect(made.runtime.snapshot().context.ecg12.phase).toBe("measured");
    tap(made, "soft5");
    expect(made.runtime.twelveLead.records()).toEqual([]);
    expect(acquired(made)).toEqual([]);
    expect(made.runtime.twelveLead.openRequest()).toBeUndefined();
    made.runtime.dispose();
  });

  it("C3-L12-018 the signal history is one for the instance, fed also while the device is off", () => {
    const made = rig();
    const history = made.runtime.signalHistory();
    made.host.clock.advanceBy(5000);
    made.host.setPatient(cabled());
    made.host.clock.advanceBy(3000);
    made.host.setPatient(cabled({ motion: true }));

    expect(made.runtime.status().powered).toBe(false);
    expect(made.runtime.signalHistory()).toBe(history);
    expect(
      history
        .freeze(5000)
        .segments.map((segment) => [segment.fromMs, segment.toMs, segment.motion]),
    ).toEqual([
      [5000, 8000, false],
      [8000, 15_000, true],
    ]);
    made.runtime.dispose();
  });

  it("C3-L12-018 C3-L12-019 the lead-off intervals follow the cable: without the 6-pole cable the chest leads are off in the record", () => {
    const made = deviceOn(
      monitoredPatient({ attachments: { ecgLeads: { set: "limb5", off: [] } } }),
    );
    toDialog(made);
    finish(made);

    const leads = made.runtime.twelveLead
      .records()
      .at(0)
      ?.signal.leadsOff.map((i) => i.lead);

    expect(leads).toEqual(["V1", "V2", "V3", "V4", "V5", "V6"]);
    made.runtime.dispose();
  });

  it("C3-L12-018 C3-PAC-038 the pulses of the pacer reach the history once each, with their capture", () => {
    const made = deviceOn(monitoredPatient({ attachments: { pads: true }, rhythm: ASYSTOLE }));
    tap(made, "pacer");
    tap(made, "soft4");
    tap(made, "soft3");
    made.runtime.send({ type: "dial.rotate", delta: 1 });
    tap(made, "soft7");
    made.host.clock.advanceBy(6000);

    const pulses = made.runtime.snapshot().context.pacer.pulses;
    const frozen = made.runtime.signalHistory().freeze(made.host.clock.now() - 5000).pulses;

    expect(pulses.length).toBeGreaterThan(3);
    expect(frozen).toEqual(
      pulses
        .filter((pulse) => pulse.atMs >= made.host.clock.now() - 5000 - 2000)
        .map((pulse) => ({ atMs: pulse.atMs, captured: pulse.captured })),
    );
    made.runtime.dispose();
  });
});
