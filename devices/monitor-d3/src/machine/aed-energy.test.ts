import { describe, expect, it } from "vitest";

import { chargeTimeMs } from "../therapy/charge-time.js";
import {
  NOT_SHOCKABLE,
  advanceToChargePhase,
  advanceToCharged,
  aedOf,
  aedRig,
  phaseOf,
} from "./aed-rig.test-support.js";
import { actionsOfType, statusNow, tapKey, therapyOf } from "./manual-rig.test-support.js";
import { press, turn } from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

/** Runs the series of shocks of a rig and returns the energies of the `defibrillate` actions. */
function shocksOf(rig: MachineRig, count: number): readonly number[] {
  for (let shock = 0; shock < count; shock += 1) {
    const energy = statusNow(rig).selectedEnergyJ ?? 200;
    rig.advance(6000 + 2600 + chargeTimeMs(energy));
    tapKey(rig, "shock");
    rig.advance(1200);
    if (phaseOf(rig) === "cpr") {
      tapKey(rig, "soft1");
    }
  }
  return actionsOfType(rig, "defibrillate").map((action) =>
    action.type === "defibrillate" ? action.energyJ : 0,
  );
}

describe("MonitorD3 AED energies", () => {
  it("D3-AED-060 D3-AED-048 OQ-2460 the energies of the shock series are 200, 300, 360 and then 360 J for an adult, 50, 70, 100 and 100 J for a child", () => {
    expect(shocksOf(aedRig({ aed: { shockSeries: 3 } }), 4)).toEqual([200, 300, 360, 360]);
    expect(
      shocksOf(aedRig({ aed: { shockSeries: 3 }, general: { patientCategory: "pediatric" } }), 4),
    ).toEqual([50, 70, 100, 100]);
  });

  it.each([
    [
      "D3-SET-401 D3-SET-402 D3-SET-403",
      { energyAdu1: 150, energyAdu2: 170, energyAdu3: 300 },
      "adult",
      [150, 170, 300, 300],
    ],
    [
      "D3-SET-404 D3-SET-405 D3-SET-406",
      { energyPed1: 20, energyPed2: 30, energyPed3: 70 },
      "pediatric",
      [20, 30, 70, 70],
    ],
  ] as const)(
    "D3-SET-401 D3-SET-402 D3-SET-403 D3-SET-404 D3-SET-405 D3-SET-406 the configured energies of the category are the first, the second and the third and later energy (case %#)",
    (_ids, aed, category, expected) => {
      const rig = aedRig({
        aed: { shockSeries: 3, ...aed },
        general: { patientCategory: category },
      });
      expect(shocksOf(rig, 4)).toEqual(expected);
    },
  );

  it("D3-AED-061 Energy:, Charging to <E> J, defibrillate.energyJ and the status selectedEnergyJ all use the AED energy of the next shock", () => {
    const rig = aedRig();
    expect(statusNow(rig).selectedEnergyJ).toBe(200);
    rig.advance(8600);
    expect(therapyOf(rig).charge?.energyJ).toBe(200);
    advanceToCharged(rig);
    tapKey(rig, "shock");
    expect(statusNow(rig).selectedEnergyJ).toBe(300);
    expect(statusNow(rig).shockCount).toBe(1);
    expect(actionsOfType(rig, "defibrillate")).toMatchObject([{ energyJ: 200 }]);
  });

  it("D3-AED-005 D3-AED-060 OQ-2460 the energy follows the mission counter: after a Manual Defib shock the first AED shock uses energy 2", () => {
    const rig = aedRig({ position: "manual" });
    tapKey(rig, "charge");
    rig.advance(5000);
    tapKey(rig, "shock");
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(statusNow(rig).selectedEnergyJ).toBe(300);
  });

  it("D3-AED-062 the category changed with the knob in AED mode: the AED energy and Energy: follow at once", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } });
    rig.advance(6000);
    expect(phaseOf(rig)).toBe("nsaMonitor");
    expect(statusNow(rig).selectedEnergyJ).toBe(200);
    turn(rig, -1);
    expect(rig.snapshot().context.focus).toBe("category");
    press(rig);
    turn(rig, 1);
    press(rig);
    expect(rig.snapshot().context.traineeSettings.category).toBe("pediatric");
    expect(statusNow(rig).selectedEnergyJ).toBe(50);
  });

  it.each(["shockAdvised", "charging", "charged"] as const)(
    "D3-AED-063 OQ-2462 in %s the category cannot be changed: the knob has no effect on it and the energy being charged stays",
    (phase) => {
      const rig = aedRig();
      advanceToChargePhase(rig, phase);
      expect(phaseOf(rig)).toBe(phase);
      turn(rig, -1);
      expect(rig.snapshot().context.focus).toBe("ecg1Gain");
      turn(rig, 1);
      expect(rig.snapshot().context.focus).toBe("ecg1Gain");
      rig.send({ type: "category.set", category: "pediatric" });
      expect(rig.snapshot().context.traineeSettings.category).toBe("adult");
      expect(statusNow(rig).selectedEnergyJ).toBe(200);
      expect(therapyOf(rig).charge?.energyJ ?? 200).toBe(200);
    },
  );

  it("D3-AED-063 a category edit that is open when the charge begins ends without a change", () => {
    const rig = aedRig();
    rig.advance(5000);
    turn(rig, -1);
    press(rig);
    expect(rig.snapshot().context.edit).toBeDefined();
    rig.advance(1000);
    expect(phaseOf(rig)).toBe("shockAdvised");
    turn(rig, 1);
    press(rig);
    expect(rig.snapshot().context.traineeSettings.category).toBe("adult");
    expect(rig.snapshot().context.edit).toBeUndefined();
  });

  it("D3-AED-063 the category can be changed again once the charge states are over", () => {
    const rig = aedRig();
    advanceToCharged(rig);
    tapKey(rig, "shock");
    rig.advance(1200);
    expect(phaseOf(rig)).toBe("cpr");
    rig.send({ type: "category.set", category: "pediatric" });
    // One shock has been delivered: energy 2 of the new category.
    expect(statusNow(rig).selectedEnergyJ).toBe(70);
  });

  it("D3-AED-064 a category change in cpr with the metronome running keeps the pattern and sends no cprMetronome; the next start uses the new category", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    tapKey(rig, "soft1");
    rig.advance(3000);
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([
      { on: true, ratio: "30:2", patient: "adult" },
    ]);
    const pattern = rig.snapshot().context.metronome;
    rig.send({ type: "category.set", category: "pediatric" });
    expect(actionsOfType(rig, "cprMetronome")).toHaveLength(1);
    expect(rig.snapshot().context.metronome).toBe(pattern);
    tapKey(rig, "soft1");
    tapKey(rig, "soft1");
    rig.advance(3000);
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([
      { on: true, ratio: "30:2" },
      { on: false },
      { on: true, ratio: "15:2", patient: "child" },
    ]);
  });

  it("D3-AED-060 the series count and the AED state are not the energy's source: the series resets in the CPR status, the energy does not", () => {
    const rig = aedRig({ aed: { shockSeries: 1 } });
    advanceToCharged(rig);
    tapKey(rig, "shock");
    rig.advance(1200);
    expect(aedOf(rig)?.series).toBe(0);
    expect(statusNow(rig).selectedEnergyJ).toBe(300);
  });
});
