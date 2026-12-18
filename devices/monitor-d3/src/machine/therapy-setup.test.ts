import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { layoutFor, manualWindowFor } from "../screen/main-screen-model.js";
import { energyOf, manualRig, selectEnergy, tapKey } from "./manual-rig.test-support.js";

const EN = createTranslator({ locale: "en", catalogues });

describe("MonitorD3 Manual Defib setup rows", () => {
  it.each([100, 360] as const)(
    "D3-SET-450 manual.defaultEnergyAdu %i J is the energy at entry and after a change to Adu",
    (energy) => {
      const rig = manualRig({ manual: { defaultEnergyAdu: energy, defaultEnergyPed: 50 } });
      expect(energyOf(rig)).toBe(energy);
      rig.send({ type: "category.set", category: "pediatric" });
      expect(energyOf(rig)).toBe(50);
      rig.send({ type: "category.set", category: "adult" });
      expect(energyOf(rig)).toBe(energy);
    },
  );

  it.each([10, 100] as const)(
    "D3-SET-451 manual.defaultEnergyPed %i J is the energy after a change to Ped",
    (energy) => {
      const rig = manualRig({ manual: { defaultEnergyPed: energy } });
      rig.send({ type: "category.set", category: "pediatric" });
      expect(energyOf(rig)).toBe(energy);
      rig.send({ type: "modeKnob.turn", position: "monitor" });
      rig.send({ type: "modeKnob.turn", position: "manual" });
      expect(energyOf(rig)).toBe(energy);
    },
  );

  it.each([
    ["co2", 163],
    ["spo2", 163],
    ["nibp", 163],
    ["off", 259],
  ] as const)(
    "D3-SET-453 D3-MAN-015 manual.monitorPara %s puts the therapy window at y %i",
    (monitorPara, top) => {
      const rig = manualRig({ manual: { monitorPara } });
      expect(layoutFor(rig.snapshot(), false).window?.box.top).toBe(top);
      expect(layoutFor(rig.snapshot(), false).window?.box.bottom).toBe(top === 163 ? 328 : 424);
    },
  );

  it.each([true, false])(
    "D3-SET-455 D3-MAN-050 manual.impedanceIndicator %s shows or hides the indicator; nothing else moves",
    (impedanceIndicator) => {
      const rig = manualRig({ manual: { impedanceIndicator } });
      const view = manualWindowFor(rig.snapshot(), true, rig.clock.now(), EN);
      expect(view?.impedance === undefined).toBe(!impedanceIndicator);
      expect(view?.energy.value).toBe("200J");
      expect(view?.shocks.value).toBe("0");
    },
  );

  it("D3-SET-456 D3-MAN-016 manual.maxEnergy 360 J is the top of the list: energyUp at 360 J changes nothing", () => {
    const rig = manualRig();
    selectEnergy(rig, 360);
    tapKey(rig, "energyUp");
    expect(energyOf(rig)).toBe(360);
  });
});
