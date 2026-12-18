import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import {
  actionsOfType,
  chargeFully,
  manualProfile,
  manualRig,
  showPads,
  tapKey,
  therapyOf,
} from "./manual-rig.test-support.js";

describe("MonitorD3 contact impedance", () => {
  it.each([
    [25, true],
    [149, true],
    [150, true],
    [300, true],
    [301, false],
    [400, false],
  ] as const)(
    "D3-SET-460 D3-MAN-045 the setup value %i ohm: the shock is delivered=%s",
    (ohm, delivered) => {
      const rig = manualRig({ simulation: { padImpedanceOhm: ohm } });
      chargeFully(rig);
      tapKey(rig, "shock");
      expect(actionsOfType(rig, "defibrillate")).toHaveLength(delivered ? 1 : 0);
      expect(therapyOf(rig).manual?.message?.kind).toBe(
        delivered ? "shockDelivered" : "impedanceHigh",
      );
    },
  );

  it("D3-SET-002 D3-SET-460 D3-MAN-054 a new setup value applies at once, also while charged, with the other fields waiting for the next switch-on", () => {
    const rig = manualRig();
    chargeFully(rig);
    rig.send({
      type: "setup.changed",
      profileId: rig.snapshot().context.profileId,
      profile: manualProfile({
        simulation: { padImpedanceOhm: 350 },
        manual: { autoDisarmS: 120 },
      }),
    });
    expect(rig.snapshot().context.padImpedanceOhm).toBe(350);
    expect(rig.snapshot().context.profile.manual.autoDisarmS).toBe(60);
    tapKey(rig, "shock");
    expect(actionsOfType(rig, "defibrillate")).toEqual([]);
    expect(therapyOf(rig).manual?.message?.kind).toBe("impedanceHigh");
  });

  it("D3-MAN-054 a change of the pads at once changes the refusal, also while charged", () => {
    const rig = manualRig();
    chargeFully(rig);
    showPads(rig, false);
    tapKey(rig, "shock");
    expect(therapyOf(rig).manual?.message?.kind).toBe("impedanceHigh");
    const again = manualRig({ pads: false });
    chargeFully(again);
    showPads(again, true);
    tapKey(again, "shock");
    expect(therapyOf(again).manual?.message?.kind).toBe("shockDelivered");
  });

  it("D3-SET-460 the factory value is 80 ohm", () => {
    expect(monitorD3FactoryProfile.simulation.padImpedanceOhm).toBe(80);
    expect(manualRig().snapshot().context.padImpedanceOhm).toBe(80);
  });
});
