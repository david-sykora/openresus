import { describe, expect, it } from "vitest";

import { aedOf, aedRig, phaseOf } from "./aed-rig.test-support.js";
import { indicatorsOf } from "./indicators.js";
import { focusTargetsOf } from "./input-selectors.js";
import { tapKey, therapyOf } from "./manual-rig.test-support.js";
import { press, turn } from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

/** The ECG1 choice of the trainee settings. */
function ecg1Of(rig: MachineRig): string {
  return rig.snapshot().context.traineeSettings.ecg.ecg1;
}

describe("MonitorD3 AED mode: what the other chapters say about it", () => {
  it("D3-AED-010 D3-SCR-061 D3-ECG-105 the cursor can reach only the category and the ECG1 gain: no parameter block, no menu", () => {
    const rig = aedRig();
    const targets = focusTargetsOf(rig.snapshot()).filter((target) => target.enabled);
    expect(targets.map((target) => target.id)).toEqual(["category", "ecg1Gain"]);
    expect(targets.some((target) => target.select?.type === "panel.open")).toBe(false);
    turn(rig, 3);
    press(rig);
    expect(rig.snapshot().context.panel).toBeUndefined();
  });

  it("D3-SCR-062 the cursor home of AED mode is the ECG1 gain slot, at every entry", () => {
    const rig = aedRig();
    expect(rig.snapshot().context.focus).toBe("ecg1Gain");
    turn(rig, 1);
    expect(rig.snapshot().context.focus).toBe("category");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(rig.snapshot().context.focus).toBe("ecg1Gain");
  });

  it("D3-ECG-005 D3-ECG-009 D3-AED-011 AED mode shows Pads on wave1 and the lead cannot be changed; leaving AED restores the choice in force before", () => {
    const rig = aedRig({ position: "monitor" });
    const before = ecg1Of(rig);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(ecg1Of(rig)).toBe("pads");
    tapKey(rig, "lead");
    expect(ecg1Of(rig)).toBe("pads");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(ecg1Of(rig)).toBe(before);
  });

  it("D3-ECG-074 no QRS or pulse tone sounds in AED mode; the volume set is kept for the other modes", () => {
    const rig = aedRig();
    const before = rig.sound.plays.length;
    rig.send({ type: "patient.qrs", at: rig.clock.now(), qrsMs: 90 });
    rig.send({ type: "patient.pulse", at: rig.clock.now() });
    expect(
      rig.sound.plays
        .slice(before)
        .filter((play) => play.id === "tone-qrs" || play.id === "tone-pulse"),
    ).toEqual([]);
  });

  it("D3-CTL-075 the key symbols of nibp, alarmPause, event and menu are drawn unlit in AED mode, and backlit again in Monitor mode", () => {
    const rig = aedRig();
    expect(indicatorsOf(rig.snapshot(), rig.clock.now()).keyBacklight).toBe(false);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(indicatorsOf(rig.snapshot(), rig.clock.now()).keyBacklight).toBe(true);
  });

  it("D3-CTL-066 D3-AED-107 the AED state is the machine's only record of the protocol: leaving AED leaves nothing of it in the therapy", () => {
    const rig = aedRig();
    rig.advance(7000);
    expect(phaseOf(rig)).toBe("shockAdvised");
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(aedOf(rig)).toBeUndefined();
    expect(therapyOf(rig)).toMatchObject({ aed: undefined, charge: undefined, manual: undefined });
  });
});
