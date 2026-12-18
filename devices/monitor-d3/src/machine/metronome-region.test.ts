import { describe, expect, it } from "vitest";

import { actionsOfType, manualRig } from "./manual-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";
import type { ManualRigOptions } from "./manual-rig.test-support.js";

/** A device in AED mode, where the metronome may run. */
function aedRig(options: ManualRigOptions = {}): MachineRig {
  return manualRig({ position: "aed", ...options });
}

/** The beats played so far. */
function beatsOf(rig: MachineRig): number {
  return rig.log.filter((line) => line === "playMetronome").length;
}

describe("MonitorD3 CPR metronome region", () => {
  it("D3-CPR-001 D3-CPR-003 D3-CPR-008 a start request in AED mode plays the first beat at once and sends cprMetronome with the ratio and the patient adult", () => {
    const rig = aedRig();
    rig.send({ type: "metronome.start" });
    expect(beatsOf(rig)).toBe(1);
    expect(actionsOfType(rig, "cprMetronome")).toEqual([
      { type: "cprMetronome", on: true, ratio: "30:2", patient: "adult", at: rig.clock.now() },
    ]);
  });

  it("D3-CPR-003 the beats follow every 545 ms; the exact edges 544 and 545 ms", () => {
    const rig = aedRig();
    rig.send({ type: "metronome.start" });
    rig.advance(544);
    expect(beatsOf(rig)).toBe(1);
    rig.advance(1);
    expect(beatsOf(rig)).toBe(2);
    rig.advance(545);
    expect(beatsOf(rig)).toBe(3);
  });

  it("D3-CPR-004 D3-CPR-005 30:2: 30 beats, voice-ventilate queued at the start of the pause, the next beat 8.6 s after the 30th, at the exact edge", () => {
    const rig = aedRig();
    rig.send({ type: "metronome.start" });
    rig.advance(29 * 545);
    expect(beatsOf(rig)).toBe(30);
    expect(rig.log.filter((line) => line === "play voice-ventilate")).toHaveLength(1);
    rig.advance(8599);
    expect(beatsOf(rig)).toBe(30);
    rig.advance(1);
    expect(beatsOf(rig)).toBe(31);
    rig.advance(29 * 545);
    expect(beatsOf(rig)).toBe(60);
    expect(rig.log.filter((line) => line === "play voice-ventilate")).toHaveLength(2);
  });

  it("D3-CPR-004 D3-SET-459 OQ-2306 a pediatric patient starts the pattern cpr.modePed 15:2, sends patient child and pauses 4.545 s", () => {
    const rig = aedRig();
    rig.send({ type: "category.set", category: "pediatric" });
    rig.send({ type: "metronome.start" });
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ ratio: "15:2", patient: "child" }]);
    rig.advance(14 * 545);
    expect(beatsOf(rig)).toBe(15);
    rig.advance(4544);
    expect(beatsOf(rig)).toBe(15);
    rig.advance(1);
    expect(beatsOf(rig)).toBe(16);
  });

  it("D3-CPR-006 D3-CPR-008 D3-SET-458 Compression only sends continuous true without a ratio, beats every 545 ms without pauses and queues no voice", () => {
    const rig = aedRig({ cpr: { modeAdu: "compressionOnly" } });
    rig.send({ type: "metronome.start" });
    expect(actionsOfType(rig, "cprMetronome")).toEqual([
      { type: "cprMetronome", on: true, continuous: true, patient: "adult", at: rig.clock.now() },
    ]);
    rig.advance(60 * 545);
    expect(beatsOf(rig)).toBe(61);
    expect(rig.log.some((line) => line === "play voice-ventilate")).toBe(false);
  });

  it("D3-CPR-004 D3-SET-459 cpr.modePed 30:2 for a pediatric patient", () => {
    const rig = aedRig({ cpr: { modePed: "30:2" } });
    rig.send({ type: "category.set", category: "pediatric" });
    rig.send({ type: "metronome.start" });
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ ratio: "30:2", patient: "child" }]);
  });

  it("D3-CPR-001 D3-SET-457 OQ-2452 with cpr.metronome off or the AED voice prompts off a start request does nothing", () => {
    for (const options of [
      { cpr: { metronome: false } },
      { aed: { voicePrompts: false } },
    ] as const) {
      const rig = aedRig(options);
      rig.send({ type: "metronome.start" });
      rig.advance(5000);
      expect(beatsOf(rig)).toBe(0);
      expect(actionsOfType(rig, "cprMetronome")).toEqual([]);
    }
  });

  it("D3-CPR-009 the stop request stops the beats at once, drops a queued voice-ventilate and sends cprMetronome off", () => {
    const rig = aedRig();
    rig.send({ type: "metronome.start" });
    rig.advance(29 * 545);
    rig.send({ type: "metronome.stop" });
    expect(rig.log.at(-2)).toBe("stop voice-ventilate");
    expect(actionsOfType(rig, "cprMetronome").at(-1)).toEqual({
      type: "cprMetronome",
      on: false,
      at: rig.clock.now(),
    });
    const beats = beatsOf(rig);
    rig.advance(20_000);
    expect(beatsOf(rig)).toBe(beats);
  });

  it("D3-CPR-009 the knob leaving aed stops the metronome; so does the switch-off", () => {
    for (const target of ["monitor", "manual", "pacer", "off"] as const) {
      const rig = aedRig();
      rig.send({ type: "metronome.start" });
      rig.advance(1000);
      rig.send({ type: "modeKnob.turn", position: target });
      expect(rig.snapshot().context.metronome.running).toBe(false);
      expect(actionsOfType(rig, "cprMetronome").at(-1)).toMatchObject({ on: false });
      const beats = beatsOf(rig);
      rig.advance(20_000);
      expect(beatsOf(rig)).toBe(beats);
    }
  });

  it("D3-CPR-010 a category change while running keeps the pattern; the next start uses the new category", () => {
    const rig = aedRig();
    rig.send({ type: "metronome.start" });
    rig.send({ type: "category.set", category: "pediatric" });
    rig.advance(29 * 545);
    expect(beatsOf(rig)).toBe(30);
    rig.advance(8600);
    expect(beatsOf(rig)).toBe(31);
    rig.send({ type: "metronome.stop" });
    rig.send({ type: "metronome.start" });
    expect(actionsOfType(rig, "cprMetronome").at(-1)).toMatchObject({
      on: true,
      ratio: "15:2",
      patient: "child",
    });
  });

  it("D3-CPR-001 a start while running does nothing; the beats go on", () => {
    const rig = aedRig();
    rig.send({ type: "metronome.start" });
    rig.advance(1000);
    rig.send({ type: "metronome.start" });
    expect(actionsOfType(rig, "cprMetronome")).toHaveLength(1);
  });

  it("D3-CPR-011 the metronome has no screen element: the state has no text of its own", () => {
    const rig = aedRig();
    rig.send({ type: "metronome.start" });
    expect(rig.snapshot().context.dialog).toBeUndefined();
    expect(rig.snapshot().context.panel).toBeUndefined();
  });

  it("D3-PWR-090 a new mission starts with the metronome off", () => {
    const rig = aedRig();
    rig.send({ type: "metronome.start" });
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(30_000);
    expect(rig.snapshot().context.metronome).toEqual({ running: false });
  });
});
