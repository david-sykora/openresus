import { describe, expect, it } from "vitest";

import {
  energyOf,
  hold,
  letGo,
  manualRig,
  selectEnergy,
  soundLog,
  statusNow,
  tapKey,
  therapyOf,
} from "./manual-rig.test-support.js";

/** The key tones played so far. */
function keyTones(log: readonly string[]): number {
  return log.filter((line) => line === "play tone-key").length;
}

describe("MonitorD3 energy selection", () => {
  it("D3-MAN-012 D3-MAN-017 energyUp and energyDown select the next energy at once; the status selectedEnergyJ follows; each step plays tone-key", () => {
    const rig = manualRig();
    tapKey(rig, "energyUp");
    expect(energyOf(rig)).toBe(300);
    expect(statusNow(rig).selectedEnergyJ).toBe(300);
    tapKey(rig, "energyDown");
    tapKey(rig, "energyDown");
    expect(energyOf(rig)).toBe(170);
    expect(statusNow(rig).selectedEnergyJ).toBe(170);
    expect(keyTones(soundLog(rig))).toBe(3);
  });

  it("D3-MAN-018 at 360 J energyUp and at 1 J energyDown change nothing, play no tone and do not wrap", () => {
    const rig = manualRig({ manual: { defaultEnergyAdu: 360 } });
    tapKey(rig, "energyUp");
    expect(energyOf(rig)).toBe(360);
    expect(keyTones(soundLog(rig))).toBe(0);
    selectEnergy(rig, 1);
    const tones = keyTones(soundLog(rig));
    tapKey(rig, "energyDown");
    expect(energyOf(rig)).toBe(1);
    expect(keyTones(soundLog(rig))).toBe(tones);
    expect(statusNow(rig).selectedEnergyJ).toBe(1);
  });

  it("D3-MAN-019 a held energy key steps at the press, at 0.5 s, then every 0.25 s with a tone each; the exact edges 499 and 500, 749 and 750, 999 and 1000 ms", () => {
    const rig = manualRig();
    hold(rig, "energyDown");
    expect(energyOf(rig)).toBe(170);
    rig.advance(499);
    expect(energyOf(rig)).toBe(170);
    rig.advance(1);
    expect(energyOf(rig)).toBe(150);
    rig.advance(249);
    expect(energyOf(rig)).toBe(150);
    rig.advance(1);
    expect(energyOf(rig)).toBe(100);
    rig.advance(249);
    expect(energyOf(rig)).toBe(100);
    rig.advance(1);
    expect(energyOf(rig)).toBe(70);
    expect(keyTones(soundLog(rig))).toBe(4);
    letGo(rig, "energyDown");
    rig.advance(5000);
    expect(energyOf(rig)).toBe(70);
  });

  it("D3-MAN-019 OQ-2454 releasing before 0.5 s gives one step only", () => {
    const rig = manualRig();
    hold(rig, "energyUp");
    rig.advance(499);
    letGo(rig, "energyUp");
    rig.advance(5000);
    expect(energyOf(rig)).toBe(300);
  });

  it("D3-MAN-018 D3-MAN-019 a held key stops at the end of the list without a tone and without wrapping", () => {
    const rig = manualRig();
    hold(rig, "energyUp");
    rig.advance(5000);
    expect(energyOf(rig)).toBe(360);
    expect(keyTones(soundLog(rig))).toBe(2);
    expect(therapyOf(rig).manual?.repeat).toBeUndefined();
  });

  it("D3-MAN-021 the energy keys work during a timed message; a step ends the message and shows ready with the new energy", () => {
    const rig = manualRig();
    tapKey(rig, "charge");
    rig.advance(3000);
    rig.send({ type: "therapy.disarm" });
    expect(therapyOf(rig).manual?.message?.kind).toBe("chargeRemoved");
    tapKey(rig, "energyUp");
    expect(therapyOf(rig).manual?.message).toBeUndefined();
    expect(energyOf(rig)).toBe(300);
    rig.advance(10_000);
    expect(therapyOf(rig).manual?.message).toBeUndefined();
  });

  it("D3-MAN-021 the energy keys work in sync and with the sync dialog open", () => {
    const rig = manualRig();
    rig.send({ type: "sync.enter" });
    expect(rig.snapshot().context.dialog).toBeDefined();
    tapKey(rig, "energyUp");
    expect(energyOf(rig)).toBe(300);
    expect(rig.snapshot().context.dialog).toBeDefined();
    rig.send({ type: "sync.confirm" });
    tapKey(rig, "energyDown");
    expect(energyOf(rig)).toBe(200);
  });

  it("D3-MAN-022 D3-MAN-023 a step while charged removes the charge, stops the tone, switches the light off and shows the notice, which stays through Enter Sync and steps", () => {
    const rig = manualRig();
    tapKey(rig, "charge");
    rig.advance(2900);
    tapKey(rig, "energyUp");
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).manual?.recharge).toBe(true);
    expect(soundLog(rig)).toContain("stop tone-charge-done");
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    tapKey(rig, "energyDown");
    expect(therapyOf(rig).manual?.recharge).toBe(true);
    expect(rig.actions.some((action) => action.type === "defibrillate")).toBe(false);
  });

  it("D3-MAN-022 a step while charging stops tone-charging and removes the charge; the new charge starts only with Charge", () => {
    const rig = manualRig();
    tapKey(rig, "charge");
    rig.advance(1000);
    tapKey(rig, "energyDown");
    expect(soundLog(rig)).toContain("stop tone-charging");
    expect(therapyOf(rig).charge).toBeUndefined();
    rig.advance(10_000);
    expect(therapyOf(rig).charge).toBeUndefined();
  });

  it("D3-MAN-020 D3-MAN-024 D3-SET-450 D3-SET-451 a category change in Manual Defib mode selects the default of the new category; the charge of another energy is removed with the notice", () => {
    const rig = manualRig({ manual: { defaultEnergyAdu: 360, defaultEnergyPed: 10 } });
    rig.send({ type: "category.set", category: "pediatric" });
    expect(energyOf(rig)).toBe(10);
    tapKey(rig, "charge");
    rig.advance(1000);
    rig.send({ type: "category.set", category: "adult" });
    expect(energyOf(rig)).toBe(360);
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).manual?.recharge).toBe(true);
    expect(soundLog(rig)).toContain("stop tone-charging");
  });

  it("D3-MAN-024 a category change whose default equals the charged energy keeps the charge", () => {
    const rig = manualRig({ manual: { defaultEnergyAdu: 100, defaultEnergyPed: 100 } });
    chargeAndWait(rig);
    rig.send({ type: "category.set", category: "pediatric" });
    expect(therapyOf(rig).charge?.phase).toBe("charged");
    expect(therapyOf(rig).manual?.recharge).toBe(false);
  });

  it("D3-MAN-060 energy selection sends no device action", () => {
    const rig = manualRig();
    tapKey(rig, "energyUp");
    tapKey(rig, "energyDown");
    expect(rig.actions.filter((action) => action.type !== "powerChanged")).toEqual([]);
  });
});

/** Presses Charge and runs the clock to charge done at 100 J. */
function chargeAndWait(rig: ReturnType<typeof manualRig>): void {
  tapKey(rig, "charge");
  rig.advance(1240);
}
