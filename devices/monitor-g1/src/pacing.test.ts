import { describe, expect, it } from "vitest";

import {
  DeviceActionSchema,
  MonitorG1StatusSchema,
  PatientRhythmSchema,
} from "@openresus/protocol";
import type { DeviceAction } from "@openresus/protocol";
import { refractoryMsForRate } from "@openresus/waveforms";
import type { IntrinsicQrs } from "@openresus/waveforms";

import {
  PACING_CURRENT_STEP_MA,
  PACING_MODE,
  PACING_PULSES_KEPT_MS,
  PACING_RATE_STEP_BPM,
  escapeIntervalMs,
  initialPacing,
  pacingDueMs,
  pacingOverlayOf,
  pacingStarted,
  pacingWakeDelayMs,
  pacingViewOf,
  settledPacing,
  statusOf,
} from "./machine/index.js";
import { startMachine } from "./machine.test-support.js";
import { ASYSTOLE, SINUS_80, attachedPatient, patientWith } from "./patient.test-support.js";

import type { PacingInput, PacingState, PacingView } from "./machine/index.js";
import type { StartedMachine } from "./machine.test-support.js";
import type { PatientOverrides } from "./patient.test-support.js";

/** The escape interval at the default 70 /min (G1-PAC-002): 60000 / 70 ms. */
const INTERVAL_70_MS = 60_000 / 70;

/** Sinus rhythm at 40 per minute: a beat every 1500 ms, slower than the default pacing rate. */
const SINUS_40 = PatientRhythmSchema.parse({ ...SINUS_80, rateBpm: 40 });

/** A machine whose snapshot has the pads attached (so the ECG source `Pads` is available), in a rhythm. */
function running(overrides: PatientOverrides = { rhythm: ASYSTOLE }, startMs = 0): StartedMachine {
  const machine = startMachine(startMs);
  machine.actor.send({ type: "patient.updated", snapshot: attachedPatient(overrides) });
  return machine;
}

/** The pacing state of a machine. */
function pacingOf(machine: StartedMachine): PacingState {
  return machine.actor.getSnapshot().context.pacing;
}

/** The view of the block of a machine. */
function viewOf(machine: StartedMachine): PacingView {
  return pacingViewOf(machine.actor.getSnapshot().context);
}

/** The `pacingChanged` actions a machine sent, in order. */
function reportsOf(machine: StartedMachine): readonly DeviceAction[] {
  return machine.actions.filter((action) => action.type === "pacingChanged");
}

/** The times of the pulses a machine delivered, as the overlay of the engine lists them. */
function pulseTimes(machine: StartedMachine): readonly number[] {
  return pacingOverlayOf(pacingOf(machine))?.pulseTimesMs ?? [];
}

/** Presses the pacing button of a machine. */
function pressPacing(machine: StartedMachine): void {
  machine.actor.send({ type: "pacing.press" });
}

/** Presses a stepper `count` times. */
function step(
  machine: StartedMachine,
  type: "pacing.rateStep" | "pacing.currentStep",
  direction: "down" | "up",
  count = 1,
): void {
  for (let press = 0; press < count; press += 1) {
    machine.actor.send({ type, direction });
  }
}

describe("MonitorG1 pacing steppers", () => {
  it("G1-PAC-002 the rate steps by 10 /min between 30 and 180 /min from 70 /min; a press at an end changes nothing and sends nothing", () => {
    expect(PACING_RATE_STEP_BPM).toBe(10);
    const machine = running();
    expect(viewOf(machine).rateBpm).toBe(70);
    step(machine, "pacing.rateStep", "up");
    expect(viewOf(machine).rateBpm).toBe(80);
    step(machine, "pacing.rateStep", "up", 10);
    expect(viewOf(machine).rateBpm).toBe(180);
    const atMax = machine.actor.getSnapshot().context;
    step(machine, "pacing.rateStep", "up");
    expect(machine.actor.getSnapshot().context).toBe(atMax);
    step(machine, "pacing.rateStep", "down", 15);
    expect(viewOf(machine).rateBpm).toBe(30);
    step(machine, "pacing.rateStep", "down");
    expect(viewOf(machine).rateBpm).toBe(30);
    step(machine, "pacing.rateStep", "up");
    expect(viewOf(machine).rateBpm).toBe(40);
    expect(machine.actions.map((action) => action.type)).toEqual(["powerChanged"]);
  });

  it("G1-PAC-003 the current steps by 5 mA between 0 and 200 mA from 60 mA; a press at an end changes nothing and sends nothing", () => {
    expect(PACING_CURRENT_STEP_MA).toBe(5);
    const machine = running();
    expect(viewOf(machine).currentMa).toBe(60);
    step(machine, "pacing.currentStep", "down");
    expect(viewOf(machine).currentMa).toBe(55);
    step(machine, "pacing.currentStep", "down", 11);
    expect(viewOf(machine).currentMa).toBe(0);
    const atMin = machine.actor.getSnapshot().context;
    step(machine, "pacing.currentStep", "down");
    expect(machine.actor.getSnapshot().context).toBe(atMin);
    step(machine, "pacing.currentStep", "up", 41);
    expect(viewOf(machine).currentMa).toBe(200);
    step(machine, "pacing.currentStep", "up");
    expect(viewOf(machine).currentMa).toBe(200);
    step(machine, "pacing.currentStep", "down");
    expect(viewOf(machine).currentMa).toBe(195);
    expect(machine.actions.map((action) => action.type)).toEqual(["powerChanged"]);
  });

  it("G1-PAC-004 the steppers work while pacing runs and keep their values when it stops", () => {
    const machine = running();
    pressPacing(machine);
    step(machine, "pacing.rateStep", "up", 2);
    step(machine, "pacing.currentStep", "up");
    expect(viewOf(machine)).toMatchObject({ on: true, rateBpm: 90, currentMa: 65 });
    pressPacing(machine);
    expect(viewOf(machine)).toMatchObject({ on: false, rateBpm: 90, currentMa: 65 });
  });
});

describe("MonitorG1 pacing start and stop", () => {
  it("G1-PAC-001 G1-PAC-005 pacing is off at the start; with the pads attached a press starts it and the next press stops it", () => {
    const padded = running();
    expect(viewOf(padded)).toMatchObject({ on: false, status: "off", buttonEnabled: true });
    pressPacing(padded);
    expect(viewOf(padded)).toMatchObject({ on: true, status: "running", buttonEnabled: true });
    expect(padded.actor.getSnapshot().value).toMatchObject({ on: { pacing: "running" } });
    pressPacing(padded);
    expect(viewOf(padded)).toMatchObject({ on: false, status: "off", buttonEnabled: true });
    expect(padded.actor.getSnapshot().value).toMatchObject({ on: { pacing: "idle" } });
  });

  it("G1-PAC-001 G1-PAC-005 G1-PLT-002 OQ-2581 without the pads and before the first snapshot the start button is disabled, the state text asks for the pads and a press starts nothing and sends nothing", () => {
    const machine = startMachine();
    const expectRefused = (): void => {
      expect(viewOf(machine)).toMatchObject({ on: false, status: "noPads", buttonEnabled: false });
      pressPacing(machine);
      expect(viewOf(machine).on).toBe(false);
      machine.clock.advanceBy(3000);
      expect(pulseTimes(machine)).toEqual([]);
      expect(reportsOf(machine)).toEqual([]);
    };
    expectRefused();
    machine.actor.send({ type: "patient.updated", snapshot: patientWith({ rhythm: ASYSTOLE }) });
    expectRefused();
    machine.actor.send({ type: "patient.updated", snapshot: attachedPatient() });
    pressPacing(machine);
    expect(viewOf(machine)).toMatchObject({ on: true, status: "running", buttonEnabled: true });
  });

  it("G1-PAC-006 G1-PAC-007 G1-PLT-013 starting sends pacingChanged on with the set rate and current, mode demand, not paused and no overdrive or pause kind; stopping sends on false with the same values", () => {
    const machine = running(undefined, 1234);
    pressPacing(machine);
    expect(reportsOf(machine)).toEqual([
      {
        type: "pacingChanged",
        on: true,
        rateBpm: 70,
        currentMa: 60,
        mode: "demand",
        paused: false,
        at: 1234,
      },
    ]);
    machine.clock.advanceBy(500);
    pressPacing(machine);
    expect(reportsOf(machine)[1]).toEqual({
      type: "pacingChanged",
      on: false,
      rateBpm: 70,
      currentMa: 60,
      mode: "demand",
      paused: false,
      at: 1734,
    });
    expect(PACING_MODE).toBe("demand");
    for (const action of reportsOf(machine)) {
      expect(DeviceActionSchema.parse(action)).toEqual(action);
      expect(action).not.toHaveProperty("overdrive");
      expect(action).not.toHaveProperty("pauseKind");
    }
  });

  it("G1-PAC-006 a change of the rate or the current while pacing runs applies at once and sends the same action with the new values; a change while it is off sends nothing", () => {
    const machine = running();
    step(machine, "pacing.rateStep", "up");
    step(machine, "pacing.currentStep", "down");
    expect(reportsOf(machine)).toEqual([]);
    pressPacing(machine);
    machine.clock.advanceBy(100);
    step(machine, "pacing.rateStep", "up");
    machine.clock.advanceBy(100);
    step(machine, "pacing.currentStep", "up", 3);
    expect(reportsOf(machine).slice(1)).toMatchObject([
      { on: true, rateBpm: 90, currentMa: 55, at: 100 },
      { on: true, rateBpm: 90, currentMa: 60, at: 200 },
      { on: true, rateBpm: 90, currentMa: 65, at: 200 },
      { on: true, rateBpm: 90, currentMa: 70, at: 200 },
    ]);
    step(machine, "pacing.rateStep", "up", 9);
    step(machine, "pacing.rateStep", "up");
    expect(reportsOf(machine)).toHaveLength(1 + 1 + 3 + 9);
    pressPacing(machine);
    expect(reportsOf(machine).at(-1)).toMatchObject({ on: false, rateBpm: 180, currentMa: 70 });
  });

  it("G1-PLT-033 the status shows the pacer fields and follows the block, also while pacing is off", () => {
    const machine = running();
    const statusNow = (): unknown =>
      MonitorG1StatusSchema.parse(statusOf(machine.actor.getSnapshot().context)).pacer;
    expect(statusNow()).toEqual({
      on: false,
      rateBpm: 70,
      currentMa: 60,
      mode: "demand",
      paused: false,
    });
    step(machine, "pacing.rateStep", "down", 2);
    step(machine, "pacing.currentStep", "up", 2);
    expect(statusNow()).toEqual({
      on: false,
      rateBpm: 50,
      currentMa: 70,
      mode: "demand",
      paused: false,
    });
    pressPacing(machine);
    expect(statusNow()).toEqual({
      on: true,
      rateBpm: 50,
      currentMa: 70,
      mode: "demand",
      paused: false,
    });
    pressPacing(machine);
    expect(statusNow()).toMatchObject({ on: false, rateBpm: 50, currentMa: 70 });
  });
});

describe("MonitorG1 pacing pulses", () => {
  it("G1-PAC-008 with no QRS of its own the pacer delivers a pulse every escape interval of the set rate, the first one escape interval after the start (OQ-2614)", () => {
    const machine = running();
    machine.clock.advanceBy(1000);
    pressPacing(machine);
    expect(escapeIntervalMs(70)).toBeCloseTo(INTERVAL_70_MS, 9);
    machine.clock.advanceBy(INTERVAL_70_MS - 1);
    expect(pulseTimes(machine)).toEqual([]);
    machine.clock.advanceBy(2);
    expect(pulseTimes(machine)).toHaveLength(1);
    machine.clock.advanceBy(3 * INTERVAL_70_MS);
    const times = pulseTimes(machine);
    expect(times).toHaveLength(4);
    times.forEach((time, index) => {
      expect(time).toBeCloseTo(1000 + (index + 1) * INTERVAL_70_MS, 6);
    });
    expect(pacingOf(machine).lastPulseAtMs).toBe(times.at(-1));
  });

  it("G1-PAC-008 OQ-2614 each pulse stays at the time it was due even when the clock moves on in one jump", () => {
    const machine = running();
    pressPacing(machine);
    machine.clock.advanceBy(5000);
    const times = pulseTimes(machine);
    expect(times).toHaveLength(5);
    times.forEach((time, index) => {
      expect(time).toBeCloseTo((index + 1) * INTERVAL_70_MS, 6);
    });
  });

  it("G1-PAC-008 the rate in force sets the interval: a pacer at 180 /min delivers a pulse every 333 ms and one at 30 /min every 2000 ms", () => {
    const fast = running();
    step(fast, "pacing.rateStep", "up", 11);
    pressPacing(fast);
    fast.clock.advanceBy(1001);
    expect(pulseTimes(fast).map(Math.round)).toEqual([333, 667, 1000]);
    const slow = running();
    step(slow, "pacing.rateStep", "down", 4);
    pressPacing(slow);
    slow.clock.advanceBy(4100);
    expect(pulseTimes(slow)).toEqual([2000, 4000]);
  });

  it("G1-PAC-008 OQ-2614 a new rate while pacing runs moves the next pulse: a faster rate whose time has passed paces at once, a slower one waits", () => {
    const machine = running();
    step(machine, "pacing.rateStep", "down", 4);
    pressPacing(machine);
    machine.clock.advanceBy(1800);
    expect(pulseTimes(machine)).toEqual([]);
    step(machine, "pacing.rateStep", "up");
    expect(pulseTimes(machine)).toEqual([1800]);
    machine.clock.advanceBy(1499);
    expect(pulseTimes(machine)).toEqual([1800]);
    machine.clock.advanceBy(1);
    expect(pulseTimes(machine)).toEqual([1800, 3300]);
    step(machine, "pacing.rateStep", "down");
    machine.clock.advanceBy(1999);
    expect(pulseTimes(machine)).toEqual([1800, 3300]);
    machine.clock.advanceBy(1);
    expect(pulseTimes(machine)).toEqual([1800, 3300, 5300]);
  });

  it("G1-PAC-005 G1-PAC-008 a stop ends the pulses, keeps the delivered ones for the sweeps and a new start begins a new escape interval", () => {
    const machine = running();
    pressPacing(machine);
    machine.clock.advanceBy(2000);
    const delivered = pulseTimes(machine);
    expect(delivered).toHaveLength(2);
    pressPacing(machine);
    machine.clock.advanceBy(5000);
    expect(pulseTimes(machine)).toEqual(delivered);
    expect(pacingOf(machine)).toMatchObject({
      on: false,
      startedAtMs: undefined,
      lastPulseAtMs: undefined,
      scannedUntilMs: undefined,
    });
    pressPacing(machine);
    machine.clock.advanceBy(INTERVAL_70_MS - 1);
    expect(pulseTimes(machine)).toEqual(delivered);
    machine.clock.advanceBy(2);
    expect(pulseTimes(machine)).toHaveLength(3);
    expect(pulseTimes(machine).at(-1)).toBeCloseTo(7000 + INTERVAL_70_MS, 6);
  });

  it("G1-PAC-008 only the pulses the sweeps can still draw are kept", () => {
    const machine = running();
    pressPacing(machine);
    machine.clock.advanceBy(PACING_PULSES_KEPT_MS * 3);
    const times = pulseTimes(machine);
    const last = times.at(-1) ?? 0;
    expect(times.length).toBeGreaterThan(10);
    expect(times.length).toBeLessThan(15);
    expect(times.every((time) => last - time <= PACING_PULSES_KEPT_MS)).toBe(true);
  });

  it("G1-PAC-008 demand: with the patient's own rate above the set rate every sensed QRS restarts the escape interval and no pulse is delivered", () => {
    const machine = running({ rhythm: SINUS_80 });
    pressPacing(machine);
    machine.clock.advanceBy(30_000);
    expect(pulseTimes(machine)).toEqual([]);
    expect(pacingOf(machine).lastSensedAtMs).toBeGreaterThan(29_000);
    expect(reportsOf(machine)).toHaveLength(1);
  });

  it("G1-PAC-008 OQ-2615 demand: with the patient's own rate below the set rate a sensed QRS moves the next pulse to one escape interval after its R peak", () => {
    const machine = running({ rhythm: SINUS_40 });
    pressPacing(machine);
    machine.clock.advanceBy(8000);
    const peaks = [205, 1705, 3205, 4705, 6205, 7705];
    expect(pulseTimes(machine).length).toBe(5);
    expect(pulseTimes(machine).map((time) => Math.round(time))).toEqual(
      peaks.slice(0, 5).map((peak) => Math.round(peak + INTERVAL_70_MS)),
    );
    expect(pacingOf(machine).lastSensedAtMs).toBe(7705);
  });

  it("G1-PAC-008 OQ-2616 without an available ECG source (II without the ECG cable) no QRS is sensed: the pacer paces at the set rate over a rhythm that would inhibit it", () => {
    const machine = running({ rhythm: SINUS_80 });
    machine.actor.send({ type: "lead.select", source: "ii" });
    pressPacing(machine);
    machine.clock.advanceBy(3000);
    expect(pulseTimes(machine)).toHaveLength(3);
  });

  it("G1-PAC-008 a rhythm without beats (VF) senses nothing and the pacer paces at the set rate", () => {
    const machine = running();
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ rhythm: ASYSTOLE }),
    });
    pressPacing(machine);
    machine.clock.advanceBy(1800);
    expect(pulseTimes(machine)).toHaveLength(2);
    expect(pacingOf(machine).lastSensedAtMs).toBeUndefined();
  });
});

/** A pacer at 60 /min (an interval of 1000 ms) that started at 0, and the settled state at a time over synthetic beats. */
function settledOver(
  beats: readonly IntrinsicQrs[],
  nowMs: number,
  captured = false,
): readonly number[] {
  const started = pacingStarted({ ...initialPacing(), rateBpm: 60 }, 0);
  const state = settledPacing(
    started,
    {
      nowMs,
      beats: (fromMs, toMs) => beats.filter((beat) => beat.atMs >= fromMs && beat.atMs < toMs),
      captured,
    },
    "due",
  );
  return state.pulses.map((pulse) => pulse.atMs);
}

describe("MonitorG1 pacing demand rule", () => {
  it("G1-PAC-008 OQ-2614 OQ-2615 a QRS before the pulse is due restarts the escape interval at its R peak: onset 900 ms and 90 ms wide gives a pulse at 945 + 1000 ms", () => {
    expect(settledOver([], 2100)).toEqual([1000, 2000]);
    expect(settledOver([{ atMs: 900, qrsMs: 90 }], 2100)).toEqual([1945]);
    expect(settledOver([{ atMs: 900, qrsMs: 90 }], 1944)).toEqual([]);
  });

  it("G1-PAC-008 OQ-2615 a QRS whose R peak is at the due time does not inhibit the pulse (the pulse comes first), one a millisecond earlier does", () => {
    expect(settledOver([{ atMs: 955, qrsMs: 90 }], 1500)).toEqual([1000]);
    expect(settledOver([{ atMs: 954, qrsMs: 90 }], 1500)).toEqual([]);
  });

  it("G1-PAC-008 OQ-2615 a QRS inside the refractory period after a pulse (256 ms at 60 /min) is not sensed, one after it is", () => {
    expect(refractoryMsForRate(60)).toBe(256);
    expect(settledOver([{ atMs: 1255, qrsMs: 90 }], 2100)).toEqual([1000, 2000]);
    expect(settledOver([{ atMs: 1256, qrsMs: 90 }], 2100)).toEqual([1000]);
    expect(settledOver([{ atMs: 1256, qrsMs: 90 }], 2400)).toEqual([1000, 2301]);
  });

  it("G1-PAC-008 OQ-2615 a beat without a QRS complex is not sensed", () => {
    expect(settledOver([{ atMs: 900, qrsMs: 0 }], 1500)).toEqual([1000]);
  });

  it("G1-PAC-008 OQ-2615 a look in several steps gives the same pulses as one look", () => {
    // The second beat lies inside the refractory period after the pulse at 1945 and is not sensed.
    const beats: readonly IntrinsicQrs[] = [
      { atMs: 900, qrsMs: 90 },
      { atMs: 2100, qrsMs: 90 },
    ];
    const state = pacingStarted({ ...initialPacing(), rateBpm: 60 }, 0);
    const reading = (nowMs: number): PacingInput => ({
      nowMs,
      beats: (fromMs, toMs) => beats.filter((beat) => beat.atMs >= fromMs && beat.atMs < toMs),
      captured: false,
    });
    let stepped = state;
    for (let nowMs = 100; nowMs <= 6000; nowMs += 100) {
      stepped = settledPacing(stepped, reading(nowMs), "due");
    }
    const once = settledPacing(state, reading(6000), "due");
    expect(stepped.pulses).toEqual(once.pulses);
    expect(once.pulses.map((pulse) => pulse.atMs)).toEqual([1945, 2945, 3945, 4945, 5945]);
  });

  it("G1-PAC-009 the capture flag of the look is the capture of every pulse it delivers", () => {
    const started = pacingStarted({ ...initialPacing(), rateBpm: 60 }, 0);
    const input: PacingInput = { nowMs: 2500, beats: undefined, captured: true };
    expect(settledPacing(started, input, "due").pulses).toEqual([
      { atMs: 1000, captured: true },
      { atMs: 2000, captured: true },
    ]);
  });

  it("G1-PAC-008 pacing off has no pulse and no wake-up delay of its own; the delay of a running pacer is at least 1 ms", () => {
    const off = initialPacing();
    const input: PacingInput = { nowMs: 5000, beats: undefined, captured: false };
    expect(settledPacing(off, input, "due")).toBe(off);
    expect(pacingDueMs(off)).toBeUndefined();
    const started = pacingStarted(off, 0);
    expect(pacingWakeDelayMs(started, 0)).toBe(Math.ceil(INTERVAL_70_MS));
    expect(pacingWakeDelayMs(started, 10_000)).toBe(1);
  });

  it("G1-PAC-008 a state that is far behind the clock delivers one pulse at the clock time and not an endless run", () => {
    const started = pacingStarted({ ...initialPacing(), rateBpm: 180 }, 0);
    const state = settledPacing(
      started,
      { nowMs: 10_000_000, beats: undefined, captured: false },
      "due",
    );
    expect(state.pulses.at(-1)?.atMs).toBe(10_000_000);
    expect(state.pulses.length).toBeGreaterThan(0);
    expect(state.pulses.length).toBeLessThanOrEqual(PACING_PULSES_KEPT_MS / 333 + 2);
  });
});

describe("MonitorG1 pacing capture", () => {
  it("G1-PAC-009 a pulse is listed as captured only when the snapshot said so when the device delivered it; the device never captures by itself, whatever the current", () => {
    const machine = running();
    step(machine, "pacing.currentStep", "up", 28);
    expect(viewOf(machine).currentMa).toBe(200);
    pressPacing(machine);
    machine.clock.advanceBy(INTERVAL_70_MS + 1);
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ rhythm: ASYSTOLE, flags: { pacingCaptured: true } }),
    });
    machine.clock.advanceBy(INTERVAL_70_MS);
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ rhythm: ASYSTOLE, flags: { pacingCaptured: false } }),
    });
    machine.clock.advanceBy(INTERVAL_70_MS);
    const overlay = pacingOverlayOf(pacingOf(machine));
    expect(overlay?.pulseTimesMs).toHaveLength(3);
    expect(overlay?.capturedPulseTimesMs).toEqual([overlay?.pulseTimesMs[1]]);
    expect(overlay).toMatchObject({ currentMa: 200, captureThresholdMa: 0 });
  });

  it("G1-PAC-008 G1-PAC-009 the overlay is empty before the first pulse and lists the refractory period of the set rate", () => {
    const machine = running();
    expect(pacingOverlayOf(pacingOf(machine))).toBeUndefined();
    pressPacing(machine);
    expect(pacingOverlayOf(pacingOf(machine))).toBeUndefined();
    machine.clock.advanceBy(900);
    expect(pacingOverlayOf(pacingOf(machine))).toMatchObject({
      refractoryMs: refractoryMsForRate(70),
      capturedPulseTimesMs: [],
    });
  });
});

describe("MonitorG1 pacing and defibrillation", () => {
  it("G1-PAC-011 starting and stopping pacing changes nothing of the charge, the energy and SYNC, and a charge, a disarm and a shock do not stop pacing", () => {
    const machine = running();
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "energy.step", direction: "down" });
    const defibrillation = (): unknown => machine.actor.getSnapshot().context.defibrillation;
    const before = defibrillation();
    pressPacing(machine);
    expect(defibrillation()).toEqual(before);
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(2600);
    expect(viewOf(machine).on).toBe(true);
    const charged = defibrillation();
    pressPacing(machine);
    expect(defibrillation()).toEqual(charged);
    pressPacing(machine);
    machine.actor.send({ type: "charge.press" });
    expect(viewOf(machine).on).toBe(true);
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(2500);
    machine.actor.send({ type: "shock.press" });
    expect(viewOf(machine).on).toBe(true);
    expect(machine.actions.filter((action) => action.type === "defibrillate")).toHaveLength(1);
  });

  it("G1-PAC-011 G1-PAC-006 OQ-2581 pacing stops when the pads are removed: no further pulse, one pacingChanged off with the set values, the state text asks for the pads", () => {
    const machine = running();
    step(machine, "pacing.rateStep", "up");
    step(machine, "pacing.currentStep", "up");
    pressPacing(machine);
    machine.clock.advanceBy(1000);
    const delivered = pulseTimes(machine);
    expect(delivered).toHaveLength(1);
    const padsOff = patientWith({ rhythm: ASYSTOLE });
    machine.actor.send({ type: "patient.updated", snapshot: padsOff });
    expect(viewOf(machine)).toEqual({
      on: false,
      status: "noPads",
      buttonEnabled: false,
      rateBpm: 80,
      currentMa: 65,
    });
    expect(machine.actor.getSnapshot().context.snapshot).toBe(padsOff);
    machine.actor.send({ type: "patient.updated", snapshot: patientWith({ rhythm: ASYSTOLE }) });
    machine.clock.advanceBy(2000);
    expect(pulseTimes(machine)).toEqual(delivered);
    expect(reportsOf(machine).slice(1)).toEqual([
      {
        type: "pacingChanged",
        on: false,
        rateBpm: 80,
        currentMa: 65,
        mode: "demand",
        paused: false,
        at: 1000,
      },
    ]);
  });

  it("G1-PAC-011 OQ-2581 pacing does not start again by itself when the pads are back: the state text reads off until the start button is pressed", () => {
    const machine = running();
    pressPacing(machine);
    machine.actor.send({ type: "patient.updated", snapshot: patientWith({ rhythm: ASYSTOLE }) });
    machine.actor.send({
      type: "patient.updated",
      snapshot: attachedPatient({ rhythm: ASYSTOLE }),
    });
    machine.clock.advanceBy(2000);
    expect(viewOf(machine)).toMatchObject({ on: false, status: "off", buttonEnabled: true });
    expect(pulseTimes(machine)).toEqual([]);
    pressPacing(machine);
    expect(viewOf(machine).on).toBe(true);
  });

  it("G1-PAC-011 G1-DEF-013 OQ-2581 the removal of the pads while pacing runs and a charge is held stops the pacing and removes the charge", () => {
    const machine = running();
    pressPacing(machine);
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(2500);
    machine.actor.send({ type: "patient.updated", snapshot: patientWith({ rhythm: ASYSTOLE }) });
    const { context, value } = machine.actor.getSnapshot();
    expect(value).toMatchObject({ on: { pacing: "idle", defibrillation: "idle" } });
    expect(context.defibrillation).toMatchObject({ phase: "idle", chargePercent: 0 });
    expect(context.pacing.on).toBe(false);
  });

  it("G1-SYN-004 OQ-2612 a synchronised shock is delivered at the paced complex of a capturing pulse of the device, 120 ms after it", () => {
    const machine = running({ rhythm: ASYSTOLE, flags: { pacingCaptured: true } });
    pressPacing(machine);
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(2500);
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(2000);
    const shocks = machine.actions.filter((action) => action.type === "defibrillate");
    expect(shocks).toHaveLength(1);
    const pulse = 3 * INTERVAL_70_MS;
    expect(shocks[0]).toMatchObject({
      synchronized: true,
      shockNumber: 1,
      at: Math.round(pulse + 120),
    });
  });

  it("G1-SYN-004 OQ-2612 the pulses of the device that did not capture are no QRS: a synchronised shock waits and is not delivered after 2 s", () => {
    const machine = running({ rhythm: ASYSTOLE, flags: { pacingCaptured: false } });
    pressPacing(machine);
    machine.actor.send({ type: "charge.press" });
    machine.clock.advanceBy(2500);
    machine.actor.send({ type: "sync.toggle" });
    machine.actor.send({ type: "shock.press" });
    machine.clock.advanceBy(2000);
    expect(machine.actions.filter((action) => action.type === "defibrillate")).toHaveLength(0);
    expect(machine.actor.getSnapshot().context.defibrillation.noQrs).toBe(true);
  });
});
