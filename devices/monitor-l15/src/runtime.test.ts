import { createSignal } from "solid-js";
import { afterEach, describe, expect, it } from "vitest";

import {
  createFakeClock,
  createRecordingAudioService,
  createSeededRng,
} from "@openresus/device-sdk";
import type {
  DeviceCommandListener,
  DeviceContext,
  RecordingAudioService,
} from "@openresus/device-sdk";
import {
  PULSE_LOOKBACK_MS,
  TWELVE_LEAD_WINDOW_MS,
  TwelveLeadError,
} from "@openresus/device-sdk/twelve-lead";
import type { PacePulse } from "@openresus/device-sdk/twelve-lead";
import { catalogues, createTranslator } from "@openresus/i18n";
import {
  DeviceInstanceIdSchema,
  FACTORY_SETUP_PROFILE_ID,
  MonitorL15StatusSchema,
  SetupProfileIdSchema,
  TwelveLeadAcquiredPayloadSchema,
} from "@openresus/protocol";
import type {
  DeviceAction,
  ElectrodeId,
  MonitorL15DeviceCommand,
  PatientSnapshot,
} from "@openresus/protocol";

import { BOOT_MS } from "./machine/harness.test-support.js";
import { deriveLeds, ledOf, selectMonitoring } from "./machine/index.js";
import { SPO2_TONE_PROFILE } from "./monitoring/rig.test-support.js";
import { createMonitorRuntime } from "./runtime.js";
import { clockText } from "./screen/clock-text.js";
import { SCREEN_TICK_MS } from "./screen/layout.js";
import { ASYSTOLE_RHYTHM, patientWith } from "./screen/patient.test-support.js";
import { factoryProfile } from "./setup-profile.js";
import { aedTrainingProfile, alsTrainingProfile } from "./setup-profiles.js";
import { patientInRhythm } from "./therapy/rhythms.test-support.js";

import type { ControlId } from "./machine/index.js";
import type { MonitorRuntime } from "./runtime.js";
import type { SetupProfile } from "./setup-profile.js";
import type { SoundStatus } from "./sound/sound-status.js";

/** What the host received from the device. */
interface Host {
  readonly context: DeviceContext<SetupProfile, MonitorL15DeviceCommand>;
  readonly clock: ReturnType<typeof createFakeClock>;
  readonly audio: RecordingAudioService;
  readonly actions: DeviceAction[];
  readonly statuses: unknown[];
  readonly setPatient: (patient: PatientSnapshot | undefined) => void;
  /** Delivers a command of the server to the listeners of the device. */
  readonly command: (command: MonitorL15DeviceCommand) => void;
  /** How many listeners of the device are subscribed now. */
  readonly listeners: () => number;
}

function createHost(setup: SetupProfile = factoryProfile): Host {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const [patient, setPatient] = createSignal<PatientSnapshot | undefined>(undefined);
  const actions: DeviceAction[] = [];
  const statuses: unknown[] = [];
  const subscribed = new Set<DeviceCommandListener<MonitorL15DeviceCommand>>();
  const context: DeviceContext<SetupProfile, MonitorL15DeviceCommand> = {
    clock,
    rng: createSeededRng(1),
    audio,
    i18n: createTranslator({ locale: "en", catalogues }),
    setupProfileId: FACTORY_SETUP_PROFILE_ID,
    deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077"),
    setup,
    patient,
    sendAction: (action) => actions.push(action),
    logEvent: () => undefined,
    reportStatus: (status) => statuses.push(status),
    commands: {
      subscribe: (listener) => {
        subscribed.add(listener);
        return () => subscribed.delete(listener);
      },
    },
  };
  return {
    context,
    clock,
    audio,
    actions,
    statuses,
    setPatient,
    command: (command): void => {
      for (const listener of subscribed) {
        listener(command);
      }
    },
    listeners: () => subscribed.size,
  };
}

const runtimes: MonitorRuntime[] = [];

/** Every sound verified: the tests of the runtime do not depend on the statuses of the manifest (L15-SND-012 has its own tests). */
function allVerified(): SoundStatus {
  return "verified";
}

function start(host: Host): MonitorRuntime {
  const runtime = createMonitorRuntime(host.context, { soundStatus: allVerified });
  runtimes.push(runtime);
  return runtime;
}

afterEach(() => {
  for (const runtime of runtimes.splice(0)) {
    runtime.dispose();
  }
});

describe("createMonitorRuntime", () => {
  it("reports a switched-off device first", () => {
    const host = createHost();
    const runtime = start(host);
    expect(runtime.status()).toEqual({
      powered: false,
      setupProfileId: FACTORY_SETUP_PROFILE_ID,
    });
    expect(host.statuses).toEqual([{ powered: false, setupProfileId: FACTORY_SETUP_PROFILE_ID }]);
  });

  it("reports a powered device with its mode and batteries as the schema allows", () => {
    const host = createHost();
    const runtime = start(host);
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    host.clock.advanceBy(BOOT_MS);
    const status = runtime.status();
    expect(MonitorL15StatusSchema.safeParse(status).success).toBe(true);
    expect(status.powered).toBe(true);
    expect(status.batteries).toBeDefined();
    expect(host.statuses.at(-1)).toEqual(status);
  });

  it("reports only changes of the status", () => {
    const host = createHost();
    const runtime = start(host);
    const before = host.statuses.length;
    runtime.send({ type: "dial.rotate", delta: 1 });
    expect(host.statuses).toHaveLength(before);
  });

  it("L15-PWR-003 sends the power action of the machine to the server", () => {
    const host = createHost();
    const runtime = start(host);
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    expect(host.actions.map((action) => action.type)).toContain("powerChanged");
  });

  it("feeds the patient snapshots of the host into the machine", () => {
    const host = createHost();
    const runtime = start(host);
    const patient = patientWith();
    host.setPatient(patient);
    expect(runtime.snapshot().context.patient).toEqual(patient);
  });

  it("L15-SCR-011 reads the session clock and the wall clock every screen tick", () => {
    const host = createHost();
    const runtime = start(host);
    const firstWall = runtime.wallEpochMs();
    expect(runtime.nowMs()).toBe(0);
    host.clock.advanceBy(SCREEN_TICK_MS * 4);
    expect(runtime.nowMs()).toBe(SCREEN_TICK_MS * 4);
    expect(runtime.wallEpochMs()).toBeGreaterThanOrEqual(firstWall);
  });

  it("stops the tick and the machine when the device is disposed", () => {
    const host = createHost();
    const runtime = start(host);
    host.clock.advanceBy(SCREEN_TICK_MS);
    runtime.dispose();
    host.clock.advanceBy(SCREEN_TICK_MS * 4);
    expect(runtime.nowMs()).toBe(SCREEN_TICK_MS);
  });
});

function powerOnAndMonitor(host: Host, runtime: MonitorRuntime, patient: PatientSnapshot): void {
  runtime.send({ type: "press.on" });
  runtime.send({ type: "release.on" });
  host.setPatient(patient);
  host.clock.advanceBy(BOOT_MS);
}

function tonesPlayed(host: Host, id: string): number {
  return host.audio.calls.filter((call) => call.type === "playTone" && call.definition.id === id)
    .length;
}

describe("createMonitorRuntime monitoring", () => {
  it("L15-ECG-007 detects the QRS complexes of the patient and works out the heart rate", () => {
    const host = createHost();
    const runtime = start(host);
    powerOnAndMonitor(host, runtime, patientWith());
    host.clock.advanceBy(20_000);
    const view = selectMonitoring(runtime.snapshot());
    expect(view.lastQrsAtMs).toBeDefined();
    expect(view.hrBpm).toBeGreaterThan(74);
    expect(view.hrBpm).toBeLessThan(86);
  });

  it("L15-ECG-008 sounds the QRS beep only when the QRS volume is above 0", () => {
    const host = createHost();
    const runtime = start(host);
    powerOnAndMonitor(host, runtime, patientWith());
    host.clock.advanceBy(10_000);
    expect(tonesPlayed(host, "tone-qrs")).toBe(0);
    runtime.send({ type: "ui.qrsVolume", volume: 5 });
    host.clock.advanceBy(10_000);
    expect(tonesPlayed(host, "tone-qrs")).toBeGreaterThan(8);
  });

  it("L15-SPO-008 sounds the pulse tone for each pulse once the SpO2 module is measuring", () => {
    const host = createHost(SPO2_TONE_PROFILE);
    const runtime = start(host);
    powerOnAndMonitor(host, runtime, patientWith());
    host.clock.advanceBy(40_000);
    expect(tonesPlayed(host, "tone-spo2-pulse")).toBeGreaterThan(5);
  });

  it("L15-SND-012 L15-SPO-008 keeps the unsure pulse tone away from the audio service with the manifest", () => {
    const host = createHost(SPO2_TONE_PROFILE);
    const runtime = createMonitorRuntime(host.context);
    runtimes.push(runtime);
    powerOnAndMonitor(host, runtime, patientWith());
    host.clock.advanceBy(40_000);
    expect(tonesPlayed(host, "tone-spo2-pulse")).toBe(0);
    expect(tonesPlayed(host, "tone-power-on")).toBe(1);
  });

  it("L15-SPO-008 sounds no pulse tone when the patient has no pulse", () => {
    const host = createHost(SPO2_TONE_PROFILE);
    const runtime = start(host);
    powerOnAndMonitor(host, runtime, patientWith({ flags: { pulsePresent: false } }));
    host.clock.advanceBy(40_000);
    expect(tonesPlayed(host, "tone-spo2-pulse")).toBe(0);
  });

  it("L15-CO2-002 detects the breaths of the patient once the sampling line is attached", () => {
    const host = createHost();
    const runtime = start(host);
    powerOnAndMonitor(host, runtime, patientWith({ attachments: { co2Line: true } }));
    host.clock.advanceBy(60_000);
    const view = selectMonitoring(runtime.snapshot());
    expect(view.co2Phase).toBe("monitoring");
    expect(view.breaths.length).toBeGreaterThan(5);
  });

  it("L15-SND-004 stops the detectors and the sounds when the device is disposed", () => {
    const host = createHost(SPO2_TONE_PROFILE);
    const runtime = start(host);
    powerOnAndMonitor(host, runtime, patientWith());
    host.clock.advanceBy(40_000);
    runtime.dispose();
    const calls = host.audio.calls.length;
    host.clock.advanceBy(20_000);
    expect(host.audio.calls).toHaveLength(calls);
  });
});

function powerOnDevice(host: Host, runtime: MonitorRuntime): void {
  runtime.send({ type: "press.on" });
  runtime.send({ type: "release.on" });
  host.clock.advanceBy(BOOT_MS + 3000);
}

function messageKeys(runtime: MonitorRuntime): readonly string[] {
  return runtime.snapshot().context.messages.active.map((message) => message.key);
}

function auxiliaryLit(runtime: MonitorRuntime): boolean {
  return ledOf(deriveLeds(runtime.snapshot(), runtime.nowMs()), "auxiliary").lit;
}

describe("createMonitorRuntime commands of the server", () => {
  it("L15-PWR-024 maps setBattery to server.setBattery for a charge and for an absent battery", () => {
    const host = createHost();
    const runtime = start(host);
    host.command({ type: "setBattery", well: 2, levelPercent: 64 });
    expect(runtime.snapshot().context.wells.well2).toEqual({ kind: "charged", chargePercent: 64 });
    host.command({ type: "setBattery", well: 2, levelPercent: "absent" });
    expect(runtime.snapshot().context.wells.well2).toEqual({ kind: "absent" });
    host.command({ type: "setBattery", well: 1, levelPercent: 0 });
    expect(runtime.snapshot().context.wells.well1).toEqual({ kind: "charged", chargePercent: 0 });
  });

  it("L15-PWR-023 maps setAuxPower to server.setAux", () => {
    const host = createHost();
    const runtime = start(host);
    host.command({ type: "setAuxPower", on: true });
    expect(runtime.snapshot().context.auxConnected).toBe(true);
    host.command({ type: "setAuxPower", on: false });
    expect(runtime.snapshot().context.auxConnected).toBe(false);
  });

  it("L15-MAN-017 maps setTherapyCable to server.cableOk and server.cableFault", () => {
    const host = createHost();
    const runtime = start(host);
    expect(runtime.snapshot().context.cableOk).toBe(true);
    host.command({ type: "setTherapyCable", connected: false });
    expect(runtime.snapshot().context.cableOk).toBe(false);
    host.command({ type: "setTherapyCable", connected: true });
    expect(runtime.snapshot().context.cableOk).toBe(true);
  });

  it("L15-AED-045 maps setNextAnalysisOverride to server.forceDecision and shows nothing", () => {
    const host = createHost();
    const runtime = start(host);
    powerOnDevice(host, runtime);
    const messages = messageKeys(runtime);
    const actions = host.actions.length;
    host.command({ type: "setNextAnalysisOverride", decision: "shock" });
    expect(runtime.snapshot().context.decisionOverride).toBe("shock");
    host.command({ type: "setNextAnalysisOverride", decision: "noShock" });
    expect(runtime.snapshot().context.decisionOverride).toBe("noShock");
    host.command({ type: "setNextAnalysisOverride", decision: "auto" });
    expect(runtime.snapshot().context.decisionOverride).toBe("auto");
    expect(messageKeys(runtime)).toEqual(messages);
    expect(host.actions).toHaveLength(actions);
  });

  it("L15-SET-001 applies an applySetupProfile command and keeps the other fields pending", () => {
    const host = createHost();
    const runtime = start(host);
    powerOnDevice(host, runtime);
    const profileId = SetupProfileIdSchema.parse("als-training");
    host.command({ type: "applySetupProfile", profileId, profile: alsTrainingProfile });
    const { context } = runtime.snapshot();
    expect(context.pendingSetup).toBe(alsTrainingProfile);
    expect(context.pendingSetupProfileId).toBe(profileId);
    expect(context.setup.monitoring.channel2).toBe(alsTrainingProfile.monitoring.channel2);
    expect(context.setup.alarms.alarmsAtPowerOn).toBe(false);
    expect(runtime.status().pendingSetupProfileId).toBe(profileId);
    expect(runtime.status().setupProfileId).toBe(FACTORY_SETUP_PROFILE_ID);
  });

  it("keeps the conditions of a command that arrives while the device is off", () => {
    const host = createHost();
    const runtime = start(host);
    host.command({ type: "setAuxPower", on: true });
    host.command({ type: "setTherapyCable", connected: false });
    expect(runtime.status()).toEqual({
      powered: false,
      setupProfileId: FACTORY_SETUP_PROFILE_ID,
    });
    powerOnDevice(host, runtime);
    expect(runtime.snapshot().context.auxConnected).toBe(true);
    expect(runtime.snapshot().context.cableOk).toBe(false);
  });

  it("stops listening to the commands when the device is disposed", () => {
    const host = createHost();
    const runtime = start(host);
    expect(host.listeners()).toBe(1);
    runtime.dispose();
    expect(host.listeners()).toBe(0);
  });

  it("L15-PWR-020 sets both wells and uses the lower-charged battery first", () => {
    const host = createHost();
    const runtime = start(host);
    powerOnDevice(host, runtime);
    host.command({ type: "setBattery", well: 1, levelPercent: 80 });
    host.command({ type: "setBattery", well: 2, levelPercent: 40 });
    expect(runtime.status()).toMatchObject({
      batteries: {
        well1: { kind: "charged", chargePercent: 80 },
        well2: { kind: "charged", chargePercent: 40 },
      },
    });
    expect(runtime.snapshot().context.inUse).toBe(2);
    host.command({ type: "setBattery", well: 1, levelPercent: 30 });
    expect(runtime.snapshot().context.inUse).toBe(1);
  });

  it("L15-PWR-021 shows the low and the replace message for the battery in use", () => {
    const host = createHost();
    const runtime = start(host);
    powerOnDevice(host, runtime);
    host.command({ type: "setBattery", well: 2, levelPercent: "absent" });
    host.command({ type: "setBattery", well: 1, levelPercent: 15 });
    expect(messageKeys(runtime)).toEqual(["batteryLow"]);
    host.command({ type: "setBattery", well: 1, levelPercent: 4 });
    expect(messageKeys(runtime)).toEqual(["replaceBattery"]);
    host.command({ type: "setBattery", well: 1, levelPercent: 50 });
    expect(messageKeys(runtime)).toEqual([]);
  });

  it("L15-PWR-022 turns the device off when the only battery is removed without auxiliary power", () => {
    const host = createHost();
    const runtime = start(host);
    powerOnDevice(host, runtime);
    host.command({ type: "setBattery", well: 2, levelPercent: "absent" });
    expect(runtime.status().powered).toBe(true);
    host.command({ type: "setBattery", well: 1, levelPercent: "absent" });
    expect(runtime.status()).toEqual({
      powered: false,
      setupProfileId: FACTORY_SETUP_PROFILE_ID,
    });
  });

  it("L15-PWR-023 lights the auxiliary power LED and drops the low-battery message on auxiliary power", () => {
    const host = createHost();
    const runtime = start(host);
    powerOnDevice(host, runtime);
    host.command({ type: "setBattery", well: 2, levelPercent: "absent" });
    host.command({ type: "setBattery", well: 1, levelPercent: 10 });
    expect(messageKeys(runtime)).toEqual(["batteryLow"]);
    expect(auxiliaryLit(runtime)).toBe(false);
    host.command({ type: "setAuxPower", on: true });
    expect(messageKeys(runtime)).toEqual([]);
    expect(auxiliaryLit(runtime)).toBe(true);
    host.command({ type: "setAuxPower", on: false });
    expect(messageKeys(runtime)).toEqual(["batteryLow"]);
    expect(auxiliaryLit(runtime)).toBe(false);
  });

  it("L15-PWR-024 sets a level directly and the factory profile does not drain it", () => {
    const host = createHost();
    const runtime = start(host);
    powerOnDevice(host, runtime);
    host.command({ type: "setBattery", well: 1, levelPercent: 33 });
    host.clock.advanceBy(60_000);
    expect(runtime.snapshot().context.wells.well1).toEqual({ kind: "charged", chargePercent: 33 });
  });
});

/** The runtime of a powered device with a patient whose pads are on. */
function powered(host: Host, patient: PatientSnapshot = patientWith()): MonitorRuntime {
  const runtime = start(host);
  host.setPatient(patient);
  runtime.send({ type: "press.on" });
  runtime.send({ type: "release.on" });
  host.clock.advanceBy(BOOT_MS);
  return runtime;
}

/** Presses and releases CHARGE or SHOCK. */
function tap(runtime: MonitorRuntime, control: "charge" | "shock" | "sync"): void {
  runtime.send({ type: `press.${control}` });
  runtime.send({ type: `release.${control}` });
}

describe("createMonitorRuntime manual therapy", () => {
  it("L15-MAN-010 starts the charge of a patient with the pads on and plays the charging tone", () => {
    const host = createHost();
    const runtime = powered(host);
    tap(runtime, "charge");
    expect(runtime.snapshot().matches({ on: { therapy: { manual: "charging" } } })).toBe(true);
    expect(tonesPlayed(host, "tone-charging")).toBe(1);
    host.clock.advanceBy(5700);
    expect(runtime.snapshot().matches({ on: { therapy: { manual: "charged" } } })).toBe(true);
    expect(tonesPlayed(host, "tone-charged")).toBe(1);
  });

  it("L15-MAN-011 refuses the charge when the snapshot of the host has the pads off", () => {
    const host = createHost();
    const runtime = powered(host, patientWith({ attachments: { pads: false } }));
    tap(runtime, "charge");
    expect(runtime.snapshot().matches({ on: { therapy: { manual: "connectElectrodes" } } })).toBe(
      true,
    );
    expect(tonesPlayed(host, "tone-charging")).toBe(0);
    host.setPatient(patientWith());
    expect(runtime.snapshot().matches({ on: { therapy: { manual: "idle" } } })).toBe(true);
  });

  it("L15-MAN-020 disarms when the pads come off the patient while the device is charged", () => {
    const host = createHost();
    const runtime = powered(host);
    tap(runtime, "charge");
    host.clock.advanceBy(5700);
    host.setPatient(patientWith({ attachments: { pads: false } }));
    expect(runtime.snapshot().matches({ on: { therapy: { manual: "disarming" } } })).toBe(true);
  });

  it("L15-MAN-021 sends the defibrillate action of a shock to the server", () => {
    const host = createHost();
    const runtime = powered(host);
    tap(runtime, "charge");
    host.clock.advanceBy(5700);
    const shockAt = host.clock.now();
    tap(runtime, "shock");
    const shocks = host.actions.filter((action) => action.type === "defibrillate");
    expect(shocks).toHaveLength(1);
    expect(shocks[0]).toMatchObject({
      type: "defibrillate",
      energyJ: 200,
      synchronized: false,
      shockNumber: 1,
    });
    expect(runtime.snapshot().context.therapy.shockAtMs).toBe(shockAt);
  });
});

describe("createMonitorRuntime synchronised cardioversion", () => {
  /** A powered device in Sync mode charged to 200 J, the clock at the end of the charge. */
  function chargedInSync(host: Host): MonitorRuntime {
    const runtime = powered(host);
    tap(runtime, "sync");
    tap(runtime, "charge");
    host.clock.advanceBy(5700);
    return runtime;
  }

  it("L15-SYN-001 L15-SYN-011 reports syncOn in the status as the schema allows and sends syncChanged", () => {
    const host = createHost();
    const runtime = powered(host);
    expect(MonitorL15StatusSchema.parse(runtime.status()).syncOn).toBe(false);
    tap(runtime, "sync");
    expect(MonitorL15StatusSchema.parse(runtime.status()).syncOn).toBe(true);
    expect(host.actions.filter((action) => action.type === "syncChanged")).toEqual([
      { type: "syncChanged", on: true, at: host.clock.now() },
    ]);
    tap(runtime, "sync");
    expect(runtime.status().syncOn).toBe(false);
    expect(host.statuses.at(-1)).toMatchObject({ syncOn: false });
  });

  it("L15-SYN-011 omits syncOn while the device is off", () => {
    const host = createHost();
    const runtime = start(host);
    expect(runtime.status()).not.toHaveProperty("syncOn");
    const poweredHost = createHost();
    const poweredRuntime = powered(poweredHost);
    tap(poweredRuntime, "sync");
    poweredRuntime.send({ type: "press.on" });
    poweredHost.clock.advanceBy(2000);
    poweredRuntime.send({ type: "release.on" });
    expect(poweredRuntime.status().powered).toBe(false);
    expect(poweredRuntime.status()).not.toHaveProperty("syncOn");
  });

  it("L15-SYN-006 L15-SYN-008 L15-SYN-009 delivers a held SHOCK at the next QRS of the patient: defibrillate and syncChanged reach the host", () => {
    const host = createHost();
    const runtime = chargedInSync(host);
    runtime.send({ type: "press.shock" });
    const pressedAt = host.clock.now();
    host.clock.advanceBy(1000);
    const shocks = host.actions.filter((action) => action.type === "defibrillate");
    expect(shocks).toHaveLength(1);
    expect(shocks[0]).toMatchObject({
      type: "defibrillate",
      energyJ: 200,
      synchronized: true,
      shockNumber: 1,
    });
    const at = shocks[0]?.at ?? 0;
    expect(at).toBeGreaterThanOrEqual(pressedAt);
    expect(at - pressedAt).toBeLessThanOrEqual(800 + 60);
    expect(host.actions.filter((action) => action.type === "syncChanged")).toHaveLength(2);
    expect(runtime.status().syncOn).toBe(false);
    expect(runtime.status().shockCount).toBe(1);
  });

  it("L15-SYN-008 the SHOCK action goes before the automatic syncChanged off", () => {
    const host = createHost();
    const runtime = chargedInSync(host);
    runtime.send({ type: "press.shock" });
    host.clock.advanceBy(1000);
    expect(host.actions.map((action) => action.type).slice(-3)).toEqual([
      "syncChanged",
      "defibrillate",
      "syncChanged",
    ]);
  });

  it("L15-SYN-006 releasing SHOCK before the QRS delivers nothing and keeps Sync on", () => {
    const host = createHost();
    const runtime = chargedInSync(host);
    runtime.send({ type: "press.shock" });
    runtime.send({ type: "release.shock" });
    host.clock.advanceBy(2000);
    expect(host.actions.filter((action) => action.type === "defibrillate")).toEqual([]);
    expect(runtime.status().syncOn).toBe(true);
  });

  it("L15-SYN-003 the SYNC LED is steady and goes off at a QRS of the patient", () => {
    const host = createHost();
    const runtime = powered(host);
    tap(runtime, "sync");
    let lit = 0;
    let dark = 0;
    for (let step = 0; step < 100; step += 1) {
      host.clock.advanceBy(50);
      const state = ledOf(deriveLeds(runtime.snapshot(), host.clock.now()), "sync").lit;
      lit += state ? 1 : 0;
      dark += state ? 0 : 1;
    }
    expect(lit).toBeGreaterThan(0);
    expect(dark).toBeGreaterThan(0);
  });

  it("L15-SYN-011 power off with Sync on reports Sync off before the power action", () => {
    const host = createHost();
    const runtime = powered(host);
    tap(runtime, "sync");
    runtime.send({ type: "press.on" });
    host.clock.advanceBy(2000);
    runtime.send({ type: "release.on" });
    const types = host.actions.map((action) => action.type);
    expect(types.slice(-2)).toEqual(["syncChanged", "powerChanged"]);
  });
});

describe("createMonitorRuntime pacing", () => {
  /** Presses and releases a control. */
  function press(runtime: MonitorRuntime, control: ControlId): void {
    runtime.send({ type: `press.${control}` });
    runtime.send({ type: `release.${control}` });
  }

  function reports(host: Host): readonly DeviceAction[] {
    return host.actions.filter((action) => action.type === "pacingChanged");
  }

  /** A powered device with a patient in asystole, the message of the self-test gone. */
  function pacingDevice(host: Host, flags: Partial<PatientSnapshot["flags"]> = {}): MonitorRuntime {
    const runtime = powered(host, patientWith({ rhythm: ASYSTOLE_RHYTHM, flags }));
    host.clock.advanceBy(3000);
    return runtime;
  }

  it("L15-PAC-016 reports the pacer in the status as the schema allows while the device is powered, and omits it while off", () => {
    const host = createHost();
    const runtime = start(host);
    expect(runtime.status()).not.toHaveProperty("pacer");
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    host.clock.advanceBy(BOOT_MS);
    expect(MonitorL15StatusSchema.parse(runtime.status()).pacer).toEqual({
      on: false,
      rateBpm: 60,
      currentMa: 0,
      mode: "demand",
      paused: false,
    });
    runtime.send({ type: "press.on" });
    host.clock.advanceBy(2000);
    runtime.send({ type: "release.on" });
    expect(runtime.status()).not.toHaveProperty("pacer");
  });

  it("L15-PAC-016 sends pacingChanged for on, rate, current, PAUSE, mode fallback and off, with the set rate, and the status follows", () => {
    const host = createHost();
    const runtime = pacingDevice(host);
    const startedAt = host.clock.now();
    press(runtime, "pacer");
    expect(runtime.status().pacer).toEqual({
      on: true,
      rateBpm: 60,
      currentMa: 0,
      mode: "demand",
      paused: false,
    });
    press(runtime, "rateUp");
    expect(runtime.status().pacer).toMatchObject({ rateBpm: 70 });
    press(runtime, "currentUp");
    press(runtime, "currentUp");
    press(runtime, "currentUp");
    expect(runtime.status().pacer).toMatchObject({ currentMa: 20 });
    runtime.send({ type: "press.pause" });
    expect(runtime.status().pacer).toMatchObject({ rateBpm: 70, paused: true });
    runtime.send({ type: "release.pause" });
    expect(runtime.status().pacer).toMatchObject({ paused: false });
    host.setPatient(
      patientWith({
        rhythm: ASYSTOLE_RHYTHM,
        attachments: { ecgLeads: { set: "limb5", off: ["LL"] } },
      }),
    );
    host.clock.advanceBy(600);
    expect(runtime.status().pacer).toMatchObject({ mode: "nonDemand" });
    press(runtime, "pacer");
    expect(runtime.status().pacer).toMatchObject({ on: false, rateBpm: 70, currentMa: 20 });
    expect(MonitorL15StatusSchema.safeParse(runtime.status()).success).toBe(true);
    expect(
      reports(host).map((action) => (action.type === "pacingChanged" ? action : undefined)),
    ).toEqual([
      {
        type: "pacingChanged",
        on: true,
        rateBpm: 60,
        currentMa: 0,
        mode: "demand",
        paused: false,
        at: startedAt,
      },
      {
        type: "pacingChanged",
        on: true,
        rateBpm: 70,
        currentMa: 0,
        mode: "demand",
        paused: false,
        at: startedAt,
      },
      {
        type: "pacingChanged",
        on: true,
        rateBpm: 70,
        currentMa: 10,
        mode: "demand",
        paused: false,
        at: startedAt,
      },
      {
        type: "pacingChanged",
        on: true,
        rateBpm: 70,
        currentMa: 20,
        mode: "demand",
        paused: false,
        at: startedAt,
      },
      {
        type: "pacingChanged",
        on: true,
        rateBpm: 70,
        currentMa: 20,
        mode: "demand",
        paused: true,
        at: startedAt,
      },
      {
        type: "pacingChanged",
        on: true,
        rateBpm: 70,
        currentMa: 20,
        mode: "demand",
        paused: false,
        at: startedAt,
      },
      {
        type: "pacingChanged",
        on: true,
        rateBpm: 70,
        currentMa: 20,
        mode: "nonDemand",
        paused: false,
        at: startedAt + 600,
      },
      {
        type: "pacingChanged",
        on: false,
        rateBpm: 70,
        currentMa: 20,
        mode: "nonDemand",
        paused: false,
        at: startedAt + 600,
      },
    ]);
  });

  it("L15-PAC-016 sends nothing when a key changes no value", () => {
    const host = createHost();
    const runtime = pacingDevice(host);
    press(runtime, "pacer");
    const sent = reports(host).length;
    press(runtime, "rateUp");
    expect(reports(host)).toHaveLength(sent + 1);
    // A key that only switches the label of the dialog, and keys that close it, change no value.
    press(runtime, "currentUp");
    press(runtime, "rateDown");
    runtime.send({ type: "press.home" });
    runtime.send({ type: "dial.press" });
    expect(reports(host)).toHaveLength(sent + 1);
  });

  it("L15-PAC-016 power off by exhausted batteries reports pacing off before powerChanged", () => {
    const host = createHost();
    const runtime = pacingDevice(host);
    press(runtime, "pacer");
    host.command({ type: "setAuxPower", on: false });
    host.command({ type: "setBattery", well: 1, levelPercent: "absent" });
    host.command({ type: "setBattery", well: 2, levelPercent: "absent" });
    const types = host.actions.map((action) => action.type);
    expect(types.slice(-2)).toEqual(["pacingChanged", "powerChanged"]);
    expect(runtime.status().powered).toBe(false);
  });

  it("L15-PAC-021 L15-SND-002 the refusals of ON, SYNC and CPR play tone-alert through the audio service", () => {
    const host = createHost();
    const runtime = pacingDevice(host);
    press(runtime, "pacer");
    const before = tonesPlayed(host, "tone-alert");
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    press(runtime, "sync");
    press(runtime, "cpr");
    expect(tonesPlayed(host, "tone-alert") - before).toBe(3);
  });

  it("L15-PAC-020 OQ-153 tone-priority3 plays once when the pads come off and every 30 s while the current is 0", () => {
    const host = createHost();
    const runtime = pacingDevice(host);
    press(runtime, "pacer");
    press(runtime, "currentUp");
    press(runtime, "currentUp");
    host.setPatient(patientWith({ rhythm: ASYSTOLE_RHYTHM, attachments: { pads: false } }));
    expect(tonesPlayed(host, "tone-priority3")).toBe(1);
    host.clock.advanceBy(29_999);
    expect(tonesPlayed(host, "tone-priority3")).toBe(1);
    host.clock.advanceBy(1);
    expect(tonesPlayed(host, "tone-priority3")).toBe(2);
    host.clock.advanceBy(30_000);
    expect(tonesPlayed(host, "tone-priority3")).toBe(3);
  });

  it("L15-PAC-035 pacing pulses and key changes play no tone", () => {
    const host = createHost();
    const runtime = pacingDevice(host);
    const before = host.audio.calls.length;
    press(runtime, "pacer");
    press(runtime, "currentUp");
    press(runtime, "currentUp");
    host.clock.advanceBy(5000);
    expect(runtime.snapshot().context.pacer.pulses.length).toBeGreaterThan(3);
    press(runtime, "pacer");
    expect(host.audio.calls.slice(before).filter((call) => call.type === "playTone")).toEqual([]);
  });

  it("L15-PAC-014 L15-ECG-007 the QRS detector senses the paced complexes of capturing pulses through the services", () => {
    const host = createHost();
    const runtime = pacingDevice(host, { pacingCaptured: true });
    runtime.send({ type: "ui.qrsVolume", volume: 5 });
    press(runtime, "pacer");
    press(runtime, "currentUp");
    for (let presses = 0; presses < 5; presses += 1) {
      press(runtime, "currentUp");
    }
    const before = tonesPlayed(host, "tone-qrs");
    host.clock.advanceBy(10_000);
    expect(tonesPlayed(host, "tone-qrs") - before).toBeGreaterThanOrEqual(8);
    expect(selectMonitoring(runtime.snapshot()).lastQrsAtMs).toBeDefined();
  });

  it("L15-PAC-014 without capture the paced pulses are not sensed: the QRS detector reports nothing in asystole", () => {
    const host = createHost();
    const runtime = pacingDevice(host, { pacingCaptured: false });
    runtime.send({ type: "ui.qrsVolume", volume: 5 });
    press(runtime, "pacer");
    for (let presses = 0; presses < 6; presses += 1) {
      press(runtime, "currentUp");
    }
    const before = tonesPlayed(host, "tone-qrs");
    host.clock.advanceBy(10_000);
    expect(tonesPlayed(host, "tone-qrs") - before).toBe(0);
  });
});

describe("createMonitorRuntime NIBP", () => {
  /** The measurement that the device will draw: the first draw of the `nibp` fork of the seeded source. */
  const SEEDED_DURATION_MS = createSeededRng(1).fork("nibp").int(35_000, 45_000);

  /** A powered device with the cuff attached and the module self-test over. */
  function nibpDevice(
    host: Host,
    overrides: Parameters<typeof patientWith>[0] = {},
  ): MonitorRuntime {
    const runtime = powered(host, patientWith({ attachments: { nibpCuff: true }, ...overrides }));
    host.clock.advanceBy(3000);
    return runtime;
  }

  function pressNibp(runtime: MonitorRuntime): void {
    runtime.send({ type: "press.nibp" });
    runtime.send({ type: "release.nibp" });
  }

  function nibpActions(host: Host): readonly DeviceAction[] {
    return host.actions.filter(
      (action) => action.type === "nibpMeasured" || action.type === "nibpFailed",
    );
  }

  it("L15-NBP-002 reports nibp in the status as the schema allows while the device is powered, and omits it while off", () => {
    const host = createHost();
    const runtime = start(host);
    expect(runtime.status()).not.toHaveProperty("nibp");
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    host.clock.advanceBy(BOOT_MS);
    expect(MonitorL15StatusSchema.parse(runtime.status()).nibp).toEqual({
      measuring: false,
      intervalMin: null,
    });
    runtime.send({ type: "press.on" });
    host.clock.advanceBy(2000);
    runtime.send({ type: "release.on" });
    expect(runtime.status()).not.toHaveProperty("nibp");
  });

  it("L15-NBP-002 the status follows the measurement and the interval", () => {
    const host = createHost();
    const runtime = nibpDevice(host);
    pressNibp(runtime);
    expect(MonitorL15StatusSchema.parse(runtime.status()).nibp).toEqual({
      measuring: true,
      intervalMin: null,
    });
    host.clock.advanceBy(SEEDED_DURATION_MS);
    expect(runtime.status().nibp).toEqual({ measuring: false, intervalMin: null });
    runtime.send({ type: "ui.nibpInterval", minutes: 15 });
    expect(MonitorL15StatusSchema.parse(runtime.status()).nibp).toEqual({
      measuring: false,
      intervalMin: 15,
    });
    expect(host.statuses.at(-1)).toEqual(runtime.status());
  });

  it("L15-NBP-002 L15-CTL-030 L15-CTL-086 NIBP lights the LED for a measurement drawn from the seeded Rng of the host", () => {
    const host = createHost();
    const runtime = nibpDevice(host);
    pressNibp(runtime);
    expect(runtime.snapshot().context.nibp.measure?.durationMs).toBe(SEEDED_DURATION_MS);
    expect(ledOf(deriveLeds(runtime.snapshot(), runtime.nowMs()), "nibp").lit).toBe(true);
    host.clock.advanceBy(SEEDED_DURATION_MS - 1);
    expect(ledOf(deriveLeds(runtime.snapshot(), runtime.nowMs()), "nibp").lit).toBe(true);
    host.clock.advanceBy(1);
    expect(ledOf(deriveLeds(runtime.snapshot(), runtime.nowMs()), "nibp").lit).toBe(false);
  });

  it("L15-NBP-007 L15-NBP-008 sends nibpMeasured with the pressures of the snapshot at the end, the MAP and the time", () => {
    const host = createHost();
    const runtime = nibpDevice(host, { vitals: { systolic: 132, diastolic: 71 } });
    pressNibp(runtime);
    host.clock.advanceBy(SEEDED_DURATION_MS);
    expect(nibpActions(host)).toEqual([
      {
        type: "nibpMeasured",
        systolic: 132,
        diastolic: 71,
        mean: 91,
        at: BOOT_MS + 3000 + SEEDED_DURATION_MS,
      },
    ]);
  });

  it("L15-NBP-008 OQ-332 sends nothing for a pulseless patient", () => {
    const host = createHost();
    const runtime = nibpDevice(host, { vitals: { systolic: null, diastolic: null } });
    pressNibp(runtime);
    host.clock.advanceBy(SEEDED_DURATION_MS);
    expect(nibpActions(host)).toEqual([]);
  });

  it("L15-NBP-006 NB15 maps setNextNibpFailure to server.nibpFailNext: the failure is armed and cleared without a message", () => {
    const host = createHost();
    const runtime = nibpDevice(host);
    const messages = messageKeys(runtime);
    host.command({ type: "setNextNibpFailure", kind: "motion" });
    expect(runtime.snapshot().context.nibp.nextFailure).toBe("motion");
    host.command({ type: "setNextNibpFailure", kind: null });
    expect(runtime.snapshot().context.nibp.nextFailure).toBeUndefined();
    expect(messageKeys(runtime)).toEqual(messages);
    expect(nibpActions(host)).toEqual([]);
  });

  it("L15-NBP-006 NB08 sends nibpFailed with the armed kind at the end of the next measurement", () => {
    const host = createHost();
    const runtime = nibpDevice(host);
    host.command({ type: "setNextNibpFailure", kind: "airLeak" });
    pressNibp(runtime);
    host.clock.advanceBy(SEEDED_DURATION_MS);
    expect(nibpActions(host)).toEqual([
      { type: "nibpFailed", kind: "airLeak", at: BOOT_MS + 3000 + SEEDED_DURATION_MS },
    ]);
    expect(messageKeys(runtime)).toContain("nibpAirLeak");
    expect(runtime.snapshot().context.nibp.nextFailure).toBeUndefined();
  });

  it("L15-NBP-006 NB08 maps failNibpNow to server.nibpFailNow: the running measurement fails at once and the armed failure is cleared", () => {
    const host = createHost();
    const runtime = nibpDevice(host);
    host.command({ type: "setNextNibpFailure", kind: "timeOut" });
    pressNibp(runtime);
    host.clock.advanceBy(10_000);
    host.command({ type: "failNibpNow", kind: "overpressure" });
    expect(nibpActions(host)).toEqual([
      { type: "nibpFailed", kind: "overpressure", at: BOOT_MS + 3000 + 10_000 },
    ]);
    expect(runtime.snapshot().context.nibp.nextFailure).toBeUndefined();
    expect(ledOf(deriveLeds(runtime.snapshot(), runtime.nowMs()), "nibp").lit).toBe(false);
  });

  it("L15-NBP-006 NB08 failNibpNow while idle is ignored", () => {
    const host = createHost();
    const runtime = nibpDevice(host);
    host.command({ type: "failNibpNow", kind: "motion" });
    expect(nibpActions(host)).toEqual([]);
    expect(messageKeys(runtime)).toEqual([]);
  });

  it("NB15 L15-NBP-006 OQ-350 an armed failure that arrives while the device is off applies after the next power on", () => {
    const host = createHost();
    const runtime = start(host);
    host.setPatient(patientWith({ attachments: { nibpCuff: true } }));
    host.command({ type: "setNextNibpFailure", kind: "weakPulse" });
    powerOnDevice(host, runtime);
    pressNibp(runtime);
    host.clock.advanceBy(SEEDED_DURATION_MS);
    expect(nibpActions(host)).toEqual([
      expect.objectContaining({ type: "nibpFailed", kind: "weakPulse" }),
    ]);
  });
});

/** The `analysisStarted` actions the host received, with their session times. */
function analysisStarts(host: Host): readonly number[] {
  return host.actions.flatMap((action) => (action.type === "analysisStarted" ? [action.at] : []));
}

describe("createMonitorRuntime analysis", () => {
  it("L15-AED-077 TH030 sends analysisStarted with the session time to the host on the first analysis", () => {
    const host = createHost(aedTrainingProfile);
    const runtime = powered(host, patientInRhythm("vf"));
    expect(analysisStarts(host)).toEqual([]);
    host.clock.advanceBy(500);
    const pressedAt = host.clock.now();
    runtime.send({ type: "press.analyze" });
    runtime.send({ type: "release.analyze" });
    expect(runtime.snapshot().matches({ on: { therapy: { aed: "analyzing" } } })).toBe(true);
    expect(analysisStarts(host)).toEqual([pressedAt]);
    host.clock.advanceBy(5400);
    expect(analysisStarts(host)).toEqual([pressedAt]);
  });

  it("L15-AED-077 TH050 sends analysisStarted again for a repeated analysis", () => {
    const host = createHost(aedTrainingProfile);
    const runtime = powered(host, patientInRhythm("sinus"));
    runtime.send({ type: "press.analyze" });
    runtime.send({ type: "release.analyze" });
    host.clock.advanceBy(5400 + 2300 + 400 + 30_000);
    expect(runtime.snapshot().matches({ on: { therapy: { aed: "cprCountdown" } } })).toBe(true);
    const repeatedAt = host.clock.now();
    runtime.send({ type: "press.analyze" });
    runtime.send({ type: "release.analyze" });
    expect(analysisStarts(host)).toHaveLength(2);
    expect(analysisStarts(host).at(-1)).toBe(repeatedAt);
  });
});

describe("createMonitorRuntime Not Implemented panel", () => {
  it("L15-OPT-008 EV01 the EVENT key opens the Not Implemented panel and sends no action", () => {
    const host = createHost();
    const runtime = powered(host);
    host.actions.length = 0;
    runtime.send({ type: "press.event" });
    runtime.send({ type: "release.event" });
    expect(runtime.snapshot().context.menu).toEqual({ kind: "placeholder", id: "notImplemented" });
    expect(host.actions).toEqual([]);
  });
});

describe("createMonitorRuntime signal history", () => {
  /** The pulses of the machine that lie in the window of the history from `windowStartMs`, as the history takes them. */
  function pulsesIn(runtime: MonitorRuntime, windowStartMs: number): readonly PacePulse[] {
    return runtime
      .snapshot()
      .context.pacer.pulses.filter(
        (pulse) =>
          pulse.atMs >= windowStartMs - PULSE_LOOKBACK_MS && pulse.atMs < windowStartMs + 10_000,
      )
      .map((pulse) => ({ atMs: pulse.atMs, captured: pulse.captured }));
  }

  it("L15-L12-015 records every patient snapshot at the time the device applies it, also while the device is off", () => {
    const host = createHost();
    const runtime = start(host);
    host.clock.advanceBy(5000);
    host.setPatient(patientWith());
    host.clock.advanceBy(3000);
    host.setPatient(patientWith({ flags: { motion: true } }));
    expect(runtime.status().powered).toBe(false);
    const segments = runtime.signalHistory().freeze(5000).segments;
    expect(segments.map((segment) => [segment.fromMs, segment.toMs, segment.motion])).toEqual([
      [5000, 8000, false],
      [8000, 15_000, true],
    ]);
  });

  it("L15-L12-015 covers nothing before the first patient snapshot arrives", () => {
    const host = createHost();
    const runtime = start(host);
    host.clock.advanceBy(5000);
    expect(() => runtime.signalHistory().freeze(0)).toThrow(TwelveLeadError);
  });

  it("L15-L12-015 keeps recording after the device is switched on and through the boot", () => {
    const host = createHost();
    const runtime = powered(host);
    host.clock.advanceBy(10_000);
    host.setPatient(patientWith({ flags: { ecgNoise: true } }));
    const starts = runtime
      .signalHistory()
      .freeze(BOOT_MS + 5000)
      .segments.map((segment) => [segment.fromMs, segment.toMs, segment.ecgNoise]);
    expect(starts).toEqual([
      [BOOT_MS + 5000, BOOT_MS + 10_000, false],
      [BOOT_MS + 10_000, BOOT_MS + 15_000, true],
    ]);
  });

  it("L15-L12-015 records the pulses the pacer delivered with the capture each had, and later snapshots change none", () => {
    const host = createHost();
    const runtime = powered(
      host,
      patientWith({ rhythm: ASYSTOLE_RHYTHM, flags: { pacingCaptured: true } }),
    );
    host.clock.advanceBy(3000);
    runtime.send({ type: "press.pacer" });
    runtime.send({ type: "release.pacer" });
    for (let presses = 0; presses < 6; presses += 1) {
      runtime.send({ type: "press.currentUp" });
      runtime.send({ type: "release.currentUp" });
    }
    host.clock.advanceBy(4000);
    host.setPatient(patientWith({ rhythm: ASYSTOLE_RHYTHM, flags: { pacingCaptured: false } }));
    host.clock.advanceBy(4000);
    const windowStartMs = host.clock.now() - 10_000;
    const frozen = runtime.signalHistory().freeze(windowStartMs).pulses;
    const delivered = pulsesIn(runtime, windowStartMs);
    expect(delivered.length).toBeGreaterThan(6);
    expect(frozen).toEqual(delivered);
    expect(new Set(frozen.map((pulse) => pulse.captured))).toEqual(new Set([true, false]));
  });

  it("L15-L12-015 records the shocks the device delivered", () => {
    const host = createHost();
    const runtime = powered(host);
    tap(runtime, "charge");
    host.clock.advanceBy(5700);
    tap(runtime, "shock");
    const shockAtMs = runtime.snapshot().context.therapy.shockTimesMs.at(-1);
    expect(shockAtMs).toBeDefined();
    expect(runtime.signalHistory().freeze(host.clock.now() - 5000).shockTimesMs).toEqual([
      shockAtMs,
    ]);
  });

  it("L15-L12-015 starts a new history when a power on brings another mains frequency", () => {
    const host = createHost();
    const runtime = start(host);
    host.setPatient(patientWith());
    const first = runtime.signalHistory();
    expect(first.freeze(0).mainsHz).toBe(60);
    const profileId = SetupProfileIdSchema.parse("als-training");
    const fiftyHertz: SetupProfile = {
      ...alsTrainingProfile,
      general: { ...alsTrainingProfile.general, lineFilterHz: 50 },
    };
    host.command({ type: "applySetupProfile", profileId, profile: fiftyHertz });
    host.clock.advanceBy(1000);
    expect(runtime.signalHistory()).toBe(first);
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    host.clock.advanceBy(BOOT_MS);
    const second = runtime.signalHistory();
    expect(runtime.snapshot().context.setup.general.lineFilterHz).toBe(50);
    expect(second).not.toBe(first);
    expect(second.freeze(1000).mainsHz).toBe(50);
    expect(first.freeze(0).mainsHz).toBe(60);
  });
});

/** A patient on a 12-lead cable with the electrodes in `off` off. */
function cablePatient(
  off: readonly ElectrodeId[] = [],
  flags: Partial<PatientSnapshot["flags"]> = {},
): PatientSnapshot {
  return patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [...off] } }, flags });
}

/** The factory setup with the status bar counting the time since power on (the record's clock text is then known). */
const ELAPSED_CLOCK_PROFILE: SetupProfile = {
  ...factoryProfile,
  general: { ...factoryProfile.general, clockMode: "elapsed" },
};

/** The 12-lead records of the instance now. */
function recordsOf(runtime: MonitorRuntime): ReturnType<MonitorRuntime["twelveLead"]["records"]> {
  return runtime.twelveLead.records();
}

describe("createMonitorRuntime 12-lead", () => {
  function press(runtime: MonitorRuntime, control: ControlId): void {
    runtime.send({ type: `press.${control}` });
    runtime.send({ type: `release.${control}` });
  }

  /** A powered device on a 12-lead cable; the message of the self-test is gone. */
  function twelveLeadDevice(host: Host, patient = cablePatient()): MonitorRuntime {
    const runtime = powered(host, patient);
    host.clock.advanceBy(3000);
    return runtime;
  }

  /** Presses 12-LEAD and passes both prompts with an age (a detent count) and `Female`. */
  function acquire(host: Host, runtime: MonitorRuntime, ageDetents = 0): void {
    press(runtime, "twelveLead");
    host.clock.advanceBy(1000);
    for (let detent = 0; detent < ageDetents; detent += 1) {
      runtime.send({ type: "dial.rotate", delta: 1 });
    }
    runtime.send({ type: "dial.press" });
    runtime.send({ type: "dial.rotate", delta: 1 });
    runtime.send({ type: "dial.press" });
  }

  function acquired(host: Host): readonly DeviceAction[] {
    return host.actions.filter((action) => action.type === "twelveLeadAcquired");
  }

  it("L15-L12-007 L15-L12-009 a clean 12-lead keeps a record with the window, age, sex, clock text and the frozen signal", () => {
    const host = createHost(ELAPSED_CLOCK_PROFILE);
    const runtime = twelveLeadDevice(host);
    expect(recordsOf(runtime)).toEqual([]);
    acquire(host, runtime, 13);
    const acquiringAt = host.clock.now();
    host.clock.advanceBy(11_000 + 1200);
    const [record, ...rest] = recordsOf(runtime);
    expect(rest).toEqual([]);
    expect(record).toMatchObject({
      deviceInstanceId: host.context.deviceInstanceId,
      deviceId: "monitor-l15",
      windowStartMs: acquiringAt + 1000,
      windowMs: TWELVE_LEAD_WINDOW_MS,
      acquiredAtMs: acquiringAt + 12_200,
      ageYears: 62,
      ageDefaulted: false,
      sex: "female",
      sexDefaulted: false,
    });
    const powerOnAtMs = runtime.snapshot().context.poweredOnAtMs ?? 0;
    expect(record?.acquiredClockText).toBe(
      clockText("elapsed", 0, acquiringAt + 12_200, powerOnAtMs),
    );
    const segments = record?.signal.segments ?? [];
    expect(segments.at(0)?.fromMs).toBe(acquiringAt + 1000);
    expect(segments.at(-1)?.toMs).toBe(acquiringAt + 1000 + TWELVE_LEAD_WINDOW_MS);
    expect(record?.signal.mainsHz).toBe(60);
  });

  it("L15-L12-007 L15-L12-015 TL-08 the frozen signal holds the intervals in which a lead was off", () => {
    const host = createHost();
    const runtime = twelveLeadDevice(host);
    acquire(host, runtime);
    host.clock.advanceBy(4000);
    host.setPatient(cablePatient(["V2"]));
    host.clock.advanceBy(1000);
    const offAtMs = host.clock.now() - 1000;
    runtime.send({ type: "press.twelveLead" });
    runtime.send({ type: "release.twelveLead" });
    host.clock.advanceBy(1200);
    const record = recordsOf(runtime).at(0);
    const intervals = record?.signal.leadsOff.filter((interval) => interval.lead === "V2") ?? [];
    expect(intervals).toHaveLength(1);
    expect(intervals[0]?.fromMs).toBe(offAtMs);
    expect(record?.signal.leadsOff.some((interval) => interval.lead === "V3")).toBe(false);
  });

  it("L15-L12-007 twelveLeadAcquired is reported once and its payload is accepted by the schema", () => {
    const host = createHost();
    const runtime = twelveLeadDevice(host);
    acquire(host, runtime, 13);
    host.clock.advanceBy(11_000 + 1200);
    const [action, ...rest] = acquired(host);
    expect(rest).toEqual([]);
    const { type, ...payload } = action ?? { type: "none" };
    expect(type).toBe("twelveLeadAcquired");
    const parsed = TwelveLeadAcquiredPayloadSchema.parse(payload);
    expect(parsed).toMatchObject({
      reportId: recordsOf(runtime).at(0)?.id,
      at: recordsOf(runtime).at(0)?.acquiredAtMs,
      windowStartMs: recordsOf(runtime).at(0)?.windowStartMs,
      ageYears: 62,
      sex: "female",
    });
  });

  it("L15-L12-007 TL-02 records are a new array per append and stay across a power off and on", () => {
    const host = createHost();
    const runtime = twelveLeadDevice(host);
    acquire(host, runtime);
    host.clock.advanceBy(12_200);
    const first = recordsOf(runtime);
    expect(first).toHaveLength(1);
    press(runtime, "twelveLead");
    host.clock.advanceBy(12_200);
    const second = recordsOf(runtime);
    expect(second).toHaveLength(2);
    expect(second).not.toBe(first);
    expect(second.at(0)).toBe(first.at(0));
    runtime.send({ type: "press.on" });
    host.clock.advanceBy(2000);
    runtime.send({ type: "release.on" });
    expect(runtime.status().powered).toBe(false);
    expect(recordsOf(runtime)).toHaveLength(2);
  });

  it("L15-L12-007 L15-SET-083 TL-12 with Auto Print on the view is requested 1 s after the analysis, and each 12-lead gets the next seq", () => {
    const host = createHost();
    const runtime = twelveLeadDevice(host);
    expect(runtime.twelveLead.openRequest()).toBeUndefined();
    acquire(host, runtime);
    host.clock.advanceBy(12_200 + 999);
    expect(runtime.twelveLead.openRequest()).toBeUndefined();
    host.clock.advanceBy(1);
    expect(runtime.twelveLead.openRequest()).toEqual({
      recordId: recordsOf(runtime).at(0)?.id,
      seq: 1,
    });
    press(runtime, "twelveLead");
    host.clock.advanceBy(12_200 + 1000);
    expect(runtime.twelveLead.openRequest()).toEqual({
      recordId: recordsOf(runtime).at(1)?.id,
      seq: 2,
    });
  });

  it("L15-L12-007 L15-SET-083 with Auto Print off the record is only listed: no request", () => {
    const host = createHost({
      ...factoryProfile,
      twelveLead: { ...factoryProfile.twelveLead, autoPrint: false },
    });
    const runtime = twelveLeadDevice(host);
    acquire(host, runtime);
    host.clock.advanceBy(12_200 + 5000);
    expect(recordsOf(runtime)).toHaveLength(1);
    expect(runtime.twelveLead.openRequest()).toBeUndefined();
    expect(acquired(host)).toHaveLength(1);
  });

  it("L15-L12-006 L15-L12-013 a cancelled and a stopped 12-lead add no record, send nothing and request nothing", () => {
    const host = createHost();
    const runtime = twelveLeadDevice(host, cablePatient([], { motion: true }));
    acquire(host, runtime);
    host.clock.advanceBy(30_000 + 5000);
    press(runtime, "twelveLead");
    host.clock.advanceBy(500);
    press(runtime, "print");
    host.clock.advanceBy(20_000);
    expect(recordsOf(runtime)).toEqual([]);
    expect(acquired(host)).toEqual([]);
    expect(runtime.twelveLead.openRequest()).toBeUndefined();
  });

  it("L15-L12-015 OQ-369 noisy data accepted soon after a power on that restarted the history start the window at the start of the history", () => {
    const host = createHost();
    const runtime = start(host);
    host.setPatient(cablePatient([], { motion: true }));
    host.clock.advanceBy(1000);
    const fiftyHertz: SetupProfile = {
      ...alsTrainingProfile,
      general: { ...alsTrainingProfile.general, lineFilterHz: 50 },
    };
    host.command({
      type: "applySetupProfile",
      profileId: SetupProfileIdSchema.parse("als-training"),
      profile: fiftyHertz,
    });
    runtime.send({ type: "press.on" });
    runtime.send({ type: "release.on" });
    const restartedAtMs = host.clock.now();
    host.clock.advanceBy(BOOT_MS);
    acquire(host, runtime);
    host.clock.advanceBy(100);
    press(runtime, "twelveLead");
    host.clock.advanceBy(1200);
    const record = recordsOf(runtime).at(0);
    expect(record?.windowStartMs).toBe(restartedAtMs);
    expect(record?.signal.mainsHz).toBe(50);
    expect(record?.signal.segments.at(0)?.fromMs).toBe(restartedAtMs);
    expect(record?.signal.segments.at(-1)?.toMs).toBe(restartedAtMs + TWELVE_LEAD_WINDOW_MS);
    expect(acquired(host)).toHaveLength(1);
    expect(acquired(host).at(0)).toMatchObject({ windowStartMs: restartedAtMs });
  });
});
