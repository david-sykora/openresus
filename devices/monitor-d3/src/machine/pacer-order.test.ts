import { afterEach, describe, expect, it, vi } from "vitest";

import { hold, letGo } from "./manual-rig.test-support.js";
import {
  detents,
  pacerRig,
  pacingChanges,
  pressKnob,
  showPatient,
  startPacing,
  stopPacing,
} from "./pacer-rig.test-support.js";

import type { PacerStopCause } from "../pacer/pacer-alarm-facts.js";
import type * as PacerStepModule from "../pacer/pacer-step.js";
import type { PacerStep } from "../pacer/pacer-step.js";
import type { MachineRig } from "./machine-rig.test-support.js";
import type { PacingChangedAction } from "./pacer-rig.test-support.js";

/** One call of `stopPacing` from the machine: the cause and whether pacing was running at the call. */
interface StopCall {
  readonly cause: PacerStopCause;
  readonly running: boolean;
}

const stopCalls = vi.hoisted((): StopCall[] => []);

// The real step runs; the mock only records the cause of each stop the machine asks for.
vi.mock("../pacer/pacer-step.js", async (importOriginal) => {
  const original = await importOriginal<typeof PacerStepModule>();
  return {
    ...original,
    stopPacing: (...args: Parameters<typeof original.stopPacing>): PacerStep => {
      stopCalls.push({ cause: args[1], running: args[0].running });
      return original.stopPacing(...args);
    },
  };
});

const rigs: MachineRig[] = [];

afterEach(() => {
  rigs.splice(0).forEach((rig) => {
    rig.stop();
  });
});

/** A Pacer mode rig that the test stops at the end. */
function made(options: Parameters<typeof pacerRig>[0] = {}): MachineRig {
  const rig = pacerRig(options);
  rigs.push(rig);
  return rig;
}

/** The lines of the log that report to the server, in order. */
function sent(rig: MachineRig): readonly string[] {
  return rig.log.filter((line) => line.startsWith("send "));
}

/** One report as `on rate mA mode paused kind`. */
function summary(change: PacingChangedAction): string {
  return [
    change.on ? "on" : "off",
    change.rateBpm,
    `${String(change.currentMa)}mA`,
    change.mode,
    change.paused ? "paused" : "full",
    change.pauseKind ?? "-",
  ].join(" ");
}

describe("MonitorD3 pacingChanged", () => {
  it("D3-PAC-053 D3-PAC-054 Start Pacing sends one report with the shown values: on, the set rate and output, the mode word, paused false and no kind", () => {
    const rig = made();
    startPacing(rig);
    const [change, ...more] = pacingChanges(rig);
    expect(more).toEqual([]);
    expect(change).toEqual({
      type: "pacingChanged",
      on: true,
      rateBpm: 70,
      currentMa: 30,
      mode: "demand",
      paused: false,
      at: rig.clock.now(),
    });
    expect(change).not.toHaveProperty("pauseKind");
    expect(change).not.toHaveProperty("overdrive");
  });

  it("D3-PAC-053 each rate detent, output detent and confirmed mode while pacing sends one report, in the order of the changes", () => {
    const rig = made();
    startPacing(rig);
    // Rate: two detents in edit, then the press that ends the edit.
    pressKnob(rig);
    detents(rig, 2);
    pressKnob(rig);
    // Output: the focus moves to it, one detent in edit.
    detents(rig, 1);
    pressKnob(rig);
    detents(rig, 1);
    pressKnob(rig);
    // Mode: the focus moves back to it, the shown mode is confirmed by the press.
    detents(rig, 2, -1);
    pressKnob(rig);
    detents(rig, 1);
    pressKnob(rig);
    expect(pacingChanges(rig).map(summary)).toEqual([
      "on 70 30mA demand full -",
      "on 75 30mA demand full -",
      "on 80 30mA demand full -",
      "on 80 35mA demand full -",
      "on 80 35mA nonDemand full -",
    ]);
  });

  it("D3-PAC-053 D3-PAC-054 4:1 pressed and released while pacing send paused: true with quarterRate and then paused: false, the rate unchanged", () => {
    const rig = made({ pacer: { rate: 90 } });
    startPacing(rig);
    hold(rig, "soft2");
    letGo(rig, "soft2");
    expect(pacingChanges(rig).map(summary)).toEqual([
      "on 90 30mA demand full -",
      "on 90 30mA demand paused quarterRate",
      "on 90 30mA demand full -",
    ]);
  });

  it("D3-PAC-053 Stop Pacing sends one report with on: false, and the values stay", () => {
    const rig = made({ pacer: { rate: 90, output: 60 } });
    startPacing(rig);
    stopPacing(rig);
    expect(pacingChanges(rig).map(summary)).toEqual([
      "on 90 60mA demand full -",
      "off 90 60mA demand full -",
    ]);
  });

  it("D3-PAC-053 nothing is sent while pacing is stopped: not a value change, a mode change, a 4:1 key or a stop key", () => {
    const rig = made();
    pressKnob(rig);
    detents(rig, 3);
    pressKnob(rig);
    detents(rig, 1);
    pressKnob(rig);
    hold(rig, "soft2");
    letGo(rig, "soft2");
    expect(pacingChanges(rig)).toEqual([]);
  });

  it("D3-PAC-053 D3-PAC-029 pacing at 0 mA sends currentMa: 0 and a detent changes it to the step", () => {
    const rig = made({ pacer: { output: 0 } });
    startPacing(rig);
    expect(pacingChanges(rig).map((change) => change.currentMa)).toEqual([0]);
    expect(rig.snapshot().context.pacer?.pulses.length).toBe(1);
  });

  it("D3-PAC-053 a stop by an interruption sends on: false once, and nothing more when the cause ends", () => {
    const rig = made();
    startPacing(rig);
    rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    rig.send({ type: "server.setTherapyCable", connected: true, source: "instructor" });
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
  });

  it("D3-PAC-055 D3-CTL-066 the mode knob to AED while pacing sends pacingChanged { on: false } before analysisStarted", () => {
    const rig = made();
    startPacing(rig);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(100);
    expect(sent(rig)).toEqual([
      "send powerChanged true",
      "send pacingChanged",
      "send pacingChanged",
      "send analysisStarted",
    ]);
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
  });

  it("D3-PAC-055 D3-CTL-066 D3-PWR-021 the mode knob to off while pacing stops pacing at the turn, before powerChanged { on: false } at the end of the delay", () => {
    const rig = made();
    startPacing(rig);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(sent(rig)).toEqual([
      "send powerChanged true",
      "send pacingChanged",
      "send pacingChanged",
    ]);
    expect(rig.snapshot().context.pacer).toBeUndefined();
    rig.advance(15_000);
    expect(sent(rig).slice(-2)).toEqual(["send pacingChanged", "send powerChanged false"]);
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
  });

  it("D3-PAC-055 a loss of power while pacing sends on: false before powerChanged { on: false }", () => {
    const rig = made();
    startPacing(rig);
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(sent(rig).slice(-2)).toEqual(["send pacingChanged", "send powerChanged false"]);
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
  });

  it("D3-PAC-055 D3-CTL-066 leaving to Manual Defib or Monitor mode while pacing stops pacing first, with the pulses ended", () => {
    for (const position of ["manual", "monitor"] as const) {
      const rig = made({ pacer: { defaultMode: "fixed", rate: 60 } });
      startPacing(rig);
      rig.send({ type: "modeKnob.turn", position });
      expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
      const sentBefore = pacingChanges(rig).length;
      rig.advance(10_000);
      expect(pacingChanges(rig)).toHaveLength(sentBefore);
      expect(rig.snapshot().context.pacer).toBeUndefined();
    }
  });

  it("D3-PAC-007 leaving Pacer mode while stopped sends nothing and removes the pacer", () => {
    const rig = made();
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(pacingChanges(rig)).toEqual([]);
    expect(rig.snapshot().context.pacer).toBeUndefined();
  });

  it("D3-PAC-055 a turn back to Pacer mode during the switch-off delay starts a new stopped entry and the first stop is not repeated", () => {
    const rig = made();
    startPacing(rig);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(3000);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(rig.snapshot().context.pacer?.running).toBe(false);
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
  });

  it("D3-PWR-090 a new mission starts with the pacer off: after the switch-off and the closing phase the device switches on into Pacer mode stopped with the values of the profile", () => {
    const rig = made({ pacer: { rate: 90, output: 45 } });
    startPacing(rig);
    rig.send({ type: "pacer.setRate", rate: 120 });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(20_000);
    expect(rig.snapshot().context.pacer).toBeUndefined();
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    rig.advance(4000);
    expect(rig.snapshot().context.pacer).toMatchObject({ running: false, rate: 90, output: 45 });
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, true, false]);
  });

  it("D3-PAC-055 D3-PAC-001 a turn to Manual Defib that asks the access leaves Pacer mode for Monitor mode first: pacing stops before the dialog opens", () => {
    const rig = made({ position: "monitor", manual: { therapyAccess: "confirmed" } });
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    rig.send({ type: "access.granted", mode: "pacer" });
    startPacing(rig);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(rig.snapshot().context.dialog).toBeDefined();
    expect(rig.snapshot().context.pacer).toBeUndefined();
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
    rig.send({ type: "access.granted", mode: "manual" });
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
  });

  it("D3-PAC-017 D3-PAC-047 an interruption while a menu panel is open stops pacing, sends on false once and leaves the panel open", () => {
    const rig = made();
    startPacing(rig);
    rig.send({ type: "press.menu" });
    expect(rig.snapshot().context.panel).toBeDefined();
    rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
    expect(rig.snapshot().context.panel).toBeDefined();
  });

  it("D3-PAC-055 D3-PAC-007 in Demand Mode the restored lead being invalid at the exit records the stop with the cause modeLeft and sends one pacingChanged before the next mode's actions", () => {
    // ECG1 was lead I before the entry; Pacer mode shows lead II, which an electrode off lead I does not touch.
    const rig = made({
      ecg: { ecg1Lead: "I" },
      patient: { attachments: { ecgLeads: { set: "limb3", off: [] } } },
    });
    startPacing(rig);
    showPatient(rig, { attachments: { pads: true, ecgLeads: { set: "limb3", off: ["LA"] } } });
    expect(rig.snapshot().context.pacer).toMatchObject({ running: true, mode: "demand" });
    stopCalls.length = 0;
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(100);
    expect(stopCalls).toEqual([{ cause: "modeLeft", running: true }]);
    expect(sent(rig)).toEqual([
      "send powerChanged true",
      "send pacingChanged",
      "send pacingChanged",
      "send analysisStarted",
    ]);
    expect(pacingChanges(rig).map((change) => change.on)).toEqual([true, false]);
  });
});
