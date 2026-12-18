import { describe, expect, it } from "vitest";

import {
  REPEAT_FIRST_MS,
  REPEAT_NEXT_MS,
  cableUnplugged,
  categoryChanged,
  enterManual,
  leaveManual,
  pressCharge,
  pressDisarm,
  pressEnergy,
  releaseEnergy,
  removeChargeSilently,
} from "./manual-step.js";
import { pressShock } from "./shock-step.js";
import { advanceTherapy, therapyDeadline } from "./therapy-advance.js";
import { FRESH_THERAPY, MESSAGE_MS } from "./therapy-model.js";
import {
  INPUT,
  inManual,
  kindsOf,
  withAedCharge,
  withEnergy,
  withRecharge,
} from "./therapy.test-support.js";

import type { TherapyInput, TherapyState } from "./therapy-model.js";

/** A charged state at 200 J: charging started at 1000 ms, done at 3900 ms. */
function chargedAt200(input: TherapyInput = INPUT): TherapyState {
  const charging = pressCharge(inManual(input), input, 1000).state;
  return advanceTherapy(charging, input, 3900).state;
}

describe("MonitorD3 Manual Defib steps", () => {
  it.each([
    ["adult", 200],
    ["pediatric", 50],
  ] as const)(
    "D3-MAN-003 entering selects the default energy of the %s category",
    (category, expected) => {
      const input = { ...INPUT, category };
      expect(inManual(input).manual?.energyJ).toBe(expected);
    },
  );

  it.each([
    [100, 10],
    [360, 100],
  ] as const)(
    "D3-SET-450 D3-SET-451 the default energies %i J (adult) and %i J (pediatric) are selected at entry",
    (adult, ped) => {
      const adultInput = { ...INPUT, defaultEnergyAdu: adult, defaultEnergyPed: ped } as const;
      expect(inManual(adultInput).manual?.energyJ).toBe(adult);
      expect(inManual({ ...adultInput, category: "pediatric" }).manual?.energyJ).toBe(ped);
    },
  );

  it("D3-MAN-003 D3-MAN-004 an earlier visit's energy is not kept; the counter keeps its value, nothing is charged, sync is off", () => {
    const visited = pressEnergy(inManual(), 1, 0).state;
    const left = leaveManual({ ...visited, shocks: 3 }, 10).state;
    const again = enterManual(left, INPUT).state;
    expect(again.manual).toMatchObject({ energyJ: 200, recharge: false, message: undefined });
    expect(again.manual?.sync.on).toBe(false);
    expect(again.shocks).toBe(3);
    expect(again.charge).toBeUndefined();
  });

  it("D3-MAN-008 entering Manual Defib removes a charge of AED mode silently and never inherits it", () => {
    const step = enterManual(withAedCharge(chargedAt200()), INPUT);
    expect(step.state.charge).toBeUndefined();
    expect(step.effects).toEqual([{ kind: "stopTone", tone: "tone-charge-done" }]);
  });

  it("D3-MAN-007 leaving the mode while charging or charged removes the charge silently: tone stops, no message, no defibrillate", () => {
    for (const state of [pressCharge(inManual(), INPUT, 0).state, chargedAt200()]) {
      const step = leaveManual(state, 5000);
      expect(step.state.charge).toBeUndefined();
      expect(step.state.manual).toBeUndefined();
      expect(step.effects.map((effect) => effect.kind)).toEqual(["stopTone"]);
    }
  });

  it("D3-MAN-017 D3-MAN-022 a step while charged removes the charge, selects the new energy and shows the notice; the tone stops", () => {
    const step = pressEnergy(chargedAt200(), 1, 4000);
    expect(step.state.charge).toBeUndefined();
    expect(step.state.manual).toMatchObject({ energyJ: 300, recharge: true });
    expect(kindsOf(step)).toEqual(["stopTone"]);
  });

  it("D3-MAN-023 the notice stays through further steps and ends with Charge", () => {
    let state = pressEnergy(chargedAt200(), 1, 4000).state;
    state = releaseEnergy(state, 1).state;
    state = pressEnergy(state, -1, 4100).state;
    expect(state.manual?.recharge).toBe(true);
    state = pressCharge(state, INPUT, 4200).state;
    expect(state.manual?.recharge).toBe(false);
  });

  it("D3-MAN-021 a step during a timed message ends it and shows ready with the new energy", () => {
    const refused = pressDisarm(chargedAt200(), 5000).state;
    expect(refused.manual?.message?.kind).toBe("chargeRemoved");
    const stepped = pressEnergy(refused, 1, 6000).state;
    expect(stepped.manual?.message).toBeUndefined();
    expect(stepped.manual?.energyJ).toBe(300);
  });

  it("D3-MAN-018 at the end of the list a press changes nothing and starts no repeat", () => {
    const top = withEnergy(inManual(), 360);
    const step = pressEnergy(top, 1, 0);
    expect(step.state).toBe(top);
    expect(step.effects).toEqual([]);
  });

  it("D3-MAN-019 a held energy key steps at the press, after 0.5 s and then every 0.25 s with a key tone each, until released", () => {
    let state = pressEnergy(inManual(), -1, 0).state;
    expect(state.manual?.energyJ).toBe(170);
    expect(therapyDeadline(state)).toBe(REPEAT_FIRST_MS);
    const tones: number[] = [];
    for (const at of [0, 499, 500, 749, 750, 999, 1000]) {
      const step = advanceTherapy(state, INPUT, at);
      tones.push(step.effects.length);
      state = step.state;
    }
    // Steps at 500, 750 and 1000 ms: three key tones, 170 -> 150 -> 100 -> 70.
    expect(tones).toEqual([0, 0, 1, 0, 1, 0, 1]);
    expect(state.manual?.energyJ).toBe(70);
    expect(REPEAT_NEXT_MS).toBe(250);
    state = releaseEnergy(state, -1).state;
    expect(advanceTherapy(state, INPUT, 5000).state.manual?.energyJ).toBe(70);
  });

  it("D3-MAN-018 D3-MAN-019 the repeat ends at the end of the list without a tone", () => {
    const state = pressEnergy(withEnergy(inManual(), 3), -1, 0).state;
    const step = advanceTherapy(state, INPUT, 10_000);
    expect(step.state.manual?.energyJ).toBe(1);
    expect(step.state.manual?.repeat).toBeUndefined();
    expect(step.effects.map((effect) => effect.kind)).toEqual(["keyTone"]);
  });

  it("D3-MAN-019 the release of the other key does not end the repeat", () => {
    const state = pressEnergy(inManual(), 1, 0).state;
    expect(releaseEnergy(state, -1).state).toBe(state);
  });

  it("D3-MAN-025 D3-MAN-030 D3-MAN-031 charge in ready starts charging at the selected energy and clears the notice; tone-charging with the sweep of the energy", () => {
    const noticed = pressEnergy(chargedAt200(), 1, 4000).state;
    const step = pressCharge(noticed, INPUT, 5000);
    expect(step.state.charge).toMatchObject({ owner: "manual", energyJ: 300, phase: "charging" });
    expect(step.state.manual?.recharge).toBe(false);
    expect(step.effects).toEqual([{ kind: "chargingTone", chargeTimeS: 4.34, volume: "med" }]);
  });

  it("D3-MAN-025 charge during a timed message starts charging", () => {
    const message = pressDisarm(chargedAt200(), 5000).state;
    const step = pressCharge(message, INPUT, 6000);
    expect(step.state.charge?.phase).toBe("charging");
    expect(step.state.manual?.message).toBeUndefined();
  });

  it("D3-MAN-026 charge with the pads cable unplugged does nothing: no charge, no effect", () => {
    const state = inManual();
    const step = pressCharge(state, { ...INPUT, therapyCable: false }, 0);
    expect(step.state).toBe(state);
    expect(step.effects).toEqual([]);
  });

  it("D3-MAN-025 the pads need not be on the patient to charge", () => {
    expect(pressCharge(inManual(), { ...INPUT, padsOn: false }, 0).state.charge?.phase).toBe(
      "charging",
    );
  });

  it("D3-MAN-032 charge while charging or charged changes nothing: no restart, no tone, no new auto-disarm time", () => {
    for (const state of [pressCharge(inManual(), INPUT, 0).state, chargedAt200()]) {
      const step = pressCharge(state, INPUT, 9000);
      expect(step.state).toBe(state);
      expect(step.effects).toEqual([]);
    }
  });

  it("D3-MAN-033 D3-MAN-036 charge done, then the auto-disarm time from charge done: not restarted by keys at the end of the list", () => {
    const state = chargedAt200();
    expect(state.charge?.phase).toBe("charged");
    expect(therapyDeadline(state)).toBe(3900 + 60_000);
    const ignored = pressEnergy(withEnergy(state, 360), 1, 20_000);
    expect(ignored.state.charge).toBe(state.charge);
  });

  it("D3-MAN-037 D3-MAN-041 the auto disarm removes the charge at its time and shows Charge Removed for 5 s", () => {
    const state = chargedAt200();
    expect(advanceTherapy(state, INPUT, 63_899).state.charge?.phase).toBe("charged");
    const step = advanceTherapy(state, INPUT, 63_900);
    expect(step.state.charge).toBeUndefined();
    expect(step.state.manual?.message).toEqual({
      kind: "chargeRemoved",
      untilMs: 63_900 + MESSAGE_MS,
      energyJ: undefined,
    });
    expect(kindsOf(step)).toEqual(["stopTone"]);
    expect(advanceTherapy(step.state, INPUT, 68_899).state.manual?.message?.kind).toBe(
      "chargeRemoved",
    );
    expect(advanceTherapy(step.state, INPUT, 68_900).state.manual?.message).toBeUndefined();
  });

  it("D3-MAN-038 D3-MAN-040 Disarm removes the charge and shows Charge Removed; a filling charge too; no device action", () => {
    for (const state of [pressCharge(inManual(), INPUT, 0).state, chargedAt200()]) {
      const step = pressDisarm(state, 4000);
      expect(step.state.charge).toBeUndefined();
      expect(step.state.manual?.message?.kind).toBe("chargeRemoved");
      expect(step.effects.map((effect) => effect.kind)).toEqual(["stopTone"]);
    }
    expect(pressDisarm(inManual(), 0).state.manual?.message).toBeUndefined();
  });

  it("D3-MAN-039 unplugging the cable removes a filling or stored charge and shows Charge Removed", () => {
    for (const state of [pressCharge(inManual(), INPUT, 0).state, chargedAt200()]) {
      const step = cableUnplugged(state, 4000);
      expect(step.state.charge).toBeUndefined();
      expect(step.state.manual?.message?.kind).toBe("chargeRemoved");
    }
    expect(cableUnplugged(inManual(), 0).state.manual?.message).toBeUndefined();
  });

  it("D3-MAN-020 D3-MAN-024 a category change selects the default energy; a charge of another energy is removed with the notice, the same energy keeps the charge", () => {
    const changed = { ...INPUT, category: "pediatric" } as const;
    const ready = categoryChanged(inManual(), changed).state;
    expect(ready.manual).toMatchObject({ energyJ: 50, recharge: false });
    const removed = categoryChanged(chargedAt200(), changed);
    expect(removed.state.charge).toBeUndefined();
    expect(removed.state.manual).toMatchObject({ energyJ: 50, recharge: true });
    expect(kindsOf(removed)).toEqual(["stopTone"]);
    const same = { ...INPUT, category: "pediatric", defaultEnergyPed: 200 } as const;
    const kept = categoryChanged(chargedAt200(), same);
    expect(kept.state.charge?.phase).toBe("charged");
    expect(kept.state.manual?.recharge).toBe(false);
  });

  it("D3-MAN-040 a silent removal without a charge changes nothing", () => {
    const state = inManual();
    expect(removeChargeSilently(state).state).toBe(state);
    expect(removeChargeSilently(FRESH_THERAPY).effects).toEqual([]);
  });

  it("D3-MAN-042 shock while not charged does nothing: ready, charging and a timed message", () => {
    for (const state of [
      inManual(),
      pressCharge(inManual(), INPUT, 0).state,
      pressDisarm(chargedAt200(), 4000).state,
    ]) {
      const step = pressShock(state, INPUT, 5000);
      expect(step.state).toBe(state);
      expect(step.effects).toEqual([]);
    }
  });

  it("D3-MAN-042 D3-MAN-043 D3-MAN-044 D3-MAN-046 shock while charged delivers at the press: defibrillate with the energy, the new counter and the time; the energy stays", () => {
    const step = pressShock({ ...chargedAt200(), shocks: 2 }, INPUT, 7000);
    expect(step.state.charge).toBeUndefined();
    expect(step.state.shocks).toBe(3);
    expect(step.state.manual).toMatchObject({
      energyJ: 200,
      message: { kind: "shockDelivered", untilMs: 12_000, energyJ: 200 },
    });
    expect(step.effects).toContainEqual({
      kind: "defibrillate",
      energyJ: 200,
      synchronized: false,
      shockNumber: 3,
      atMs: 7000,
    });
    expect(kindsOf(step)).toEqual(["stopTone", "defibrillate", "shockDelivered"]);
  });

  it.each([
    [{ padsOn: false, impedanceOhm: 80 }],
    [{ padsOn: true, impedanceOhm: 301 }],
    [{ padsOn: true, impedanceOhm: 400 }],
  ] as const)(
    "D3-MAN-045 shock with %j is refused: no defibrillate, the counter stays, the charge is removed, Impedance Too High shows 5 s",
    (override) => {
      const input = { ...INPUT, ...override };
      const step = pressShock({ ...chargedAt200(), shocks: 2 }, input, 7000);
      expect(step.state.shocks).toBe(2);
      expect(step.state.charge).toBeUndefined();
      expect(step.state.manual?.message).toEqual({
        kind: "impedanceHigh",
        untilMs: 12_000,
        energyJ: undefined,
      });
      expect(kindsOf(step)).toEqual(["stopTone"]);
    },
  );

  it("D3-MAN-045 D3-SET-460 exactly 300 ohm with the pads on delivers the shock", () => {
    const step = pressShock(chargedAt200(), { ...INPUT, impedanceOhm: 300 }, 7000);
    expect(step.state.shocks).toBe(1);
  });

  it("D3-MAN-023 D3-MAN-044 the notice is gone after a shock", () => {
    const noticed = releaseEnergy(pressEnergy(chargedAt200(), 1, 4000).state, 1).state;
    expect(noticed.manual?.recharge).toBe(true);
    const charged = advanceTherapy(pressCharge(noticed, INPUT, 5000).state, INPUT, 10_000).state;
    const shocked = pressShock(withRecharge(charged, true), INPUT, 10_000);
    expect(shocked.state.manual?.recharge).toBe(false);
  });

  it("D3-MAN-041 D3-MAN-044 D3-MAN-045 each 5 s message returns to ready at its time and not 1 ms before", () => {
    const delivered = pressShock(chargedAt200(), INPUT, 7000).state;
    expect(advanceTherapy(delivered, INPUT, 11_999).state.manual?.message?.kind).toBe(
      "shockDelivered",
    );
    expect(advanceTherapy(delivered, INPUT, 12_000).state.manual?.message).toBeUndefined();
  });

  it("D3-MAN-040 the progress guard: a clock that jumps far ahead handles every due event in time order and ends", () => {
    const state = pressEnergy(chargedAt200(), 1, 4000).state;
    const far = advanceTherapy(pressCharge(state, INPUT, 4100).state, INPUT, 10_000_000);
    expect(far.state.charge).toBeUndefined();
    expect(therapyDeadline(far.state)).toBeUndefined();
  });
});
