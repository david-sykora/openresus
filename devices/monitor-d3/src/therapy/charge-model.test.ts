import { describe, expect, it } from "vitest";

import {
  advanceCharge,
  chargeDeadline,
  releaseCharge,
  removeCharge,
  startCharge,
} from "./charge-model.js";

import type { ChargeRequest, ChargeState } from "./charge-model.js";

const REQUEST: ChargeRequest = { owner: "manual", energyJ: 200, autoDisarmS: 60, volume: "med" };

/** A stored charge: charged at 2900 ms with an auto-disarm time of 60 s. */
function charged(owner: ChargeRequest["owner"] = "manual"): ChargeState {
  const started = startCharge({ ...REQUEST, owner }, 0).charge;
  if (started === undefined) {
    throw new Error("a started charge exists");
  }
  const done = advanceCharge(started, 2900).charge;
  if (done === undefined) {
    throw new Error("a charge that is done exists");
  }
  return done;
}

describe("MonitorD3 shared charge model", () => {
  it("D3-MAN-029 D3-MAN-030 starting a charge sets the done time from the energy and starts tone-charging with the charge time as its sweep length", () => {
    const step = startCharge(REQUEST, 1000);
    expect(step.charge).toMatchObject({ phase: "charging", startedAtMs: 1000, doneAtMs: 3900 });
    expect(step.effects).toEqual([{ kind: "chargingTone", chargeTimeS: 2.9, volume: "med" }]);
  });

  it.each([
    [1, 0.2],
    [100, 1.24],
    [360, 5.2],
  ] as const)("D3-MAN-029 D3-SND-006 the sweep of %i J is %f s", (energyJ, seconds) => {
    expect(startCharge({ ...REQUEST, energyJ }, 0).effects).toEqual([
      { kind: "chargingTone", chargeTimeS: seconds, volume: "med" },
    ]);
  });

  it("D3-MAN-033 charge done at its time and not 1 ms before: tone-charging stops and tone-charge-done starts at once", () => {
    const started = startCharge(REQUEST, 0).charge;
    if (started === undefined) {
      throw new Error("a started charge exists");
    }
    expect(advanceCharge(started, 2899)).toEqual({
      charge: started,
      effects: [],
      autoDisarmedAtMs: undefined,
    });
    const done = advanceCharge(started, 2900);
    expect(done.charge?.phase).toBe("charged");
    expect(done.effects).toEqual([
      { kind: "stopTone", tone: "tone-charging" },
      { kind: "chargeDoneTone", volume: "med" },
    ]);
  });

  it("D3-MAN-036 the auto-disarm time counts from charge done and ends the charge at that time and not 1 ms before", () => {
    const charge = charged();
    expect(chargeDeadline(charge)).toBe(2900 + 60_000);
    expect(advanceCharge(charge, 62_899).charge).toBe(charge);
    const ended = advanceCharge(charge, 62_900);
    expect(ended.charge).toBeUndefined();
    expect(ended.autoDisarmedAtMs).toBe(62_900);
    expect(ended.effects).toEqual([{ kind: "stopTone", tone: "tone-charge-done" }]);
  });

  it("D3-SET-452 the auto-disarm time is the one of the request: 30 s and 120 s at their exact edge", () => {
    for (const seconds of [30, 120]) {
      const started = startCharge({ ...REQUEST, autoDisarmS: seconds }, 0).charge;
      const done = started === undefined ? undefined : advanceCharge(started, 2900).charge;
      expect(done === undefined ? 0 : chargeDeadline(done)).toBe(2900 + seconds * 1000);
    }
  });

  it("D3-MAN-040 every removal stops the tone of its phase and sends no action", () => {
    const filling = startCharge(REQUEST, 0).charge;
    expect(filling === undefined ? [] : removeCharge(filling).effects).toEqual([
      { kind: "stopTone", tone: "tone-charging" },
    ]);
    expect(removeCharge(charged()).effects).toEqual([
      { kind: "stopTone", tone: "tone-charge-done" },
    ]);
    expect(removeCharge(charged()).charge).toBeUndefined();
  });

  it("D3-MAN-044 D3-MAN-043 a shock stops tone-charge-done, raises the counter and sends defibrillate with the energy of the charge; no tone", () => {
    const step = releaseCharge(charged(), 4, { refused: false, synchronized: false, atMs: 5000 });
    expect(step).toMatchObject({ charge: undefined, shocks: 5, delivered: true });
    expect(step.effects).toEqual([
      { kind: "stopTone", tone: "tone-charge-done" },
      { kind: "defibrillate", energyJ: 200, synchronized: false, shockNumber: 5, atMs: 5000 },
      { kind: "shockDelivered" },
    ]);
  });

  it("D3-MAN-045 a refused shock removes the charge, keeps the counter and sends nothing", () => {
    const step = releaseCharge(charged(), 4, { refused: true, synchronized: false, atMs: 5000 });
    expect(step).toMatchObject({ charge: undefined, shocks: 4, delivered: false });
    expect(step.effects).toEqual([{ kind: "stopTone", tone: "tone-charge-done" }]);
  });

  it("D3-MAN-047 the counter never decreases and stops at 999, the most the protocol carries", () => {
    const step = releaseCharge(charged(), 999, { refused: false, synchronized: false, atMs: 5000 });
    expect(step.shocks).toBe(999);
  });

  it("D3-MAN-048 the charge model is one implementation for the owners manual and aed: the owner is kept and the AED auto-disarm time is the request's", () => {
    const aed = charged("aed");
    expect(aed.owner).toBe("aed");
    const started = startCharge({ ...REQUEST, owner: "aed", autoDisarmS: 90 }, 0);
    expect(started.charge).toMatchObject({ owner: "aed", autoDisarmMs: 90_000 });
    expect(releaseCharge(aed, 0, { refused: false, synchronized: false, atMs: 1 }).shocks).toBe(1);
  });
});
