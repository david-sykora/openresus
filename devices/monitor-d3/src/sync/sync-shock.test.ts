import { describe, expect, it } from "vitest";

import { pressCharge, pressEnergy } from "../therapy/manual-step.js";
import { pressShock } from "../therapy/shock-step.js";
import { advanceTherapy, therapyDeadline } from "../therapy/therapy-advance.js";
import { INPUT, inManual, kindsOf } from "../therapy/therapy.test-support.js";
import {
  SYNC_DELAY_MS,
  armShock,
  deliverArmed,
  releaseShock,
  rwaveDetected,
} from "./sync-shock.js";
import { confirmSync } from "./sync-step.js";

import type { TherapyInput, TherapyState } from "../therapy/therapy-model.js";

/** Sync on and a stored charge at 200 J (charged at 3900 ms), the key not pressed. */
function syncCharged(input: TherapyInput = INPUT): TherapyState {
  const on = confirmSync(inManual(input), 0).state;
  return advanceTherapy(pressCharge(on, input, 1000).state, input, 3900).state;
}

describe("MonitorD3 synchronised shock", () => {
  it("D3-SYN-013 shock pressed while charged with sync on arms the shock; nothing is delivered at the press", () => {
    const step = pressShock(syncCharged(), INPUT, 4000);
    expect(step.state.manual?.sync.armed).toEqual({ pressedAtMs: 4000, deliverAtMs: undefined });
    expect(step.effects).toEqual([]);
    expect(step.state.shocks).toBe(0);
  });

  it("D3-SYN-013 a press that started before charge done does not arm: while charging the key does nothing", () => {
    const on = confirmSync(inManual(), 0).state;
    const charging = pressCharge(on, INPUT, 1000).state;
    expect(pressShock(charging, INPUT, 2000).state).toBe(charging);
    // The key is still held at charge done: nothing is armed and an R wave delivers nothing.
    const done = advanceTherapy(charging, INPUT, 3900).state;
    expect(done.manual?.sync.armed).toBeUndefined();
    expect(rwaveDetected(done, INPUT, 4000, 4000).state.shocks).toBe(0);
  });

  it("D3-SYN-013 D3-SYN-016 the armed shock is delivered 30 ms after the peak of the first R wave at or after the press, at that time and not 1 ms before", () => {
    const armed = pressShock(syncCharged(), INPUT, 4000).state;
    const seen = rwaveDetected(armed, INPUT, 4500, 4460);
    expect(seen.state.manual?.sync.armed?.deliverAtMs).toBe(4500 + SYNC_DELAY_MS);
    expect(therapyDeadline(seen.state)).toBe(4530);
    expect(advanceTherapy(seen.state, INPUT, 4529).state.shocks).toBe(0);
    const shot = advanceTherapy(seen.state, INPUT, 4530);
    expect(shot.state.shocks).toBe(1);
    expect(shot.effects).toContainEqual({
      kind: "defibrillate",
      energyJ: 200,
      synchronized: true,
      shockNumber: 1,
      atMs: 4530,
    });
    expect(kindsOf(shot)).toEqual([
      "stopTone",
      "defibrillate",
      "shockDelivered",
      "syncChanged",
      "alarm",
    ]);
  });

  it("D3-SYN-013 an R wave whose peak is before the press does not time the shock; the next one does", () => {
    const armed = pressShock(syncCharged(), INPUT, 4000).state;
    const early = rwaveDetected(armed, INPUT, 3990, 4010).state;
    expect(early.manual?.sync.armed?.deliverAtMs).toBeUndefined();
    const next = rwaveDetected(early, INPUT, 4990, 4960).state;
    expect(next.manual?.sync.armed?.deliverAtMs).toBe(5020);
  });

  it("D3-SYN-013 an R wave whose peak is exactly at the press times the shock", () => {
    const armed = pressShock(syncCharged(), INPUT, 4000).state;
    expect(rwaveDetected(armed, INPUT, 4000, 3990).state.manual?.sync.armed?.deliverAtMs).toBe(
      4030,
    );
  });

  it("D3-SYN-013 OQ-2446 a detection that comes after peak + 30 ms delivers at once and `at` is the delivery time", () => {
    const armed = pressShock(syncCharged(), INPUT, 4000).state;
    const late = rwaveDetected(armed, INPUT, 4500, 4600);
    expect(late.state.shocks).toBe(1);
    expect(late.effects).toContainEqual({
      kind: "defibrillate",
      energyJ: 200,
      synchronized: true,
      shockNumber: 1,
      atMs: 4600,
    });
  });

  it("D3-SYN-014 releasing shock before an R wave cancels: no shock, still charged with its tones and timer", () => {
    const armed = pressShock(syncCharged(), INPUT, 4000).state;
    const released = releaseShock(armed);
    expect(released.state.manual?.sync.armed).toBeUndefined();
    expect(released.state.charge?.phase).toBe("charged");
    expect(rwaveDetected(released.state, INPUT, 4500, 4500).state.shocks).toBe(0);
    expect(releaseShock(released.state).state).toBe(released.state);
  });

  it("D3-SYN-014 OQ-2447 once an R wave was accepted the delivery is committed", () => {
    const seen = rwaveDetected(
      pressShock(syncCharged(), INPUT, 4000).state,
      INPUT,
      4500,
      4500,
    ).state;
    expect(releaseShock(seen).state).toBe(seen);
  });

  it("D3-SYN-015 no R wave while held: nothing is delivered and the auto disarm still removes the charge at its time, even while held", () => {
    const armed = pressShock(syncCharged(), INPUT, 4000).state;
    expect(advanceTherapy(armed, INPUT, 63_899).state.charge?.phase).toBe("charged");
    const disarmed = advanceTherapy(armed, INPUT, 63_900);
    expect(disarmed.state.charge).toBeUndefined();
    expect(disarmed.state.manual?.sync.armed).toBeUndefined();
    expect(disarmed.state.manual?.message?.kind).toBe("chargeRemoved");
    expect(disarmed.state.shocks).toBe(0);
  });

  it("D3-MAN-022 D3-SYN-012 an energy step while the shock is held removes the charge and ends the attempt", () => {
    const armed = pressShock(syncCharged(), INPUT, 4000).state;
    const stepped = pressEnergy(armed, 1, 4100).state;
    expect(stepped.charge).toBeUndefined();
    expect(stepped.manual?.sync.armed).toBeUndefined();
    expect(stepped.manual?.sync.on).toBe(true);
  });

  it("D3-SYN-016 a synchronised shock is a shock of 07: the impedance refusal removes the charge and shows Impedance Too High, no action", () => {
    const armed = pressShock(
      syncCharged({ ...INPUT, impedanceOhm: 301 }),
      { ...INPUT, impedanceOhm: 301 },
      4000,
    ).state;
    const step = rwaveDetected(armed, { ...INPUT, impedanceOhm: 301 }, 4500, 4500);
    const shot = advanceTherapy(step.state, { ...INPUT, impedanceOhm: 301 }, 4530);
    expect(shot.state.shocks).toBe(0);
    expect(shot.state.manual?.message?.kind).toBe("impedanceHigh");
    expect(kindsOf(shot)).toEqual(["stopTone"]);
    expect(shot.state.manual?.sync.on).toBe(true);
  });

  it("D3-SYN-017 D3-SET-490 after a delivered synchronised shock `No` switches sync off at the delivery as Exit Sync", () => {
    const armed = pressShock(syncCharged(), INPUT, 4000).state;
    const shot = advanceTherapy(rwaveDetected(armed, INPUT, 4500, 4500).state, INPUT, 4530);
    expect(shot.state.manual?.sync.on).toBe(false);
    expect(kindsOf(shot)).toEqual([
      "stopTone",
      "defibrillate",
      "shockDelivered",
      "syncChanged",
      "alarm",
    ]);
    expect(shot.effects.at(-2)).toEqual({ kind: "syncChanged", on: false, atMs: 4530 });
    expect(shot.effects.at(-1)).toEqual({ kind: "alarm", trigger: "sync.exited" });
  });

  it("D3-SYN-017 D3-SET-490 `Yes` keeps sync on after the shock", () => {
    const input = { ...INPUT, syncAfterShock: true };
    const armed = pressShock(syncCharged(input), input, 4000).state;
    const shot = advanceTherapy(rwaveDetected(armed, input, 4500, 4500).state, input, 4530);
    expect(shot.state.manual?.sync.on).toBe(true);
    expect(kindsOf(shot)).toEqual(["stopTone", "defibrillate", "shockDelivered"]);
  });

  it("D3-SYN-008 the peaks of the R waves are recorded while sync is on and trimmed to 30 s", () => {
    let state = confirmSync(inManual(), 0).state;
    for (const peak of [1000, 2000, 40_000]) {
      state = rwaveDetected(state, INPUT, peak, peak).state;
    }
    expect(state.manual?.sync.rwavePeaks).toEqual([40_000]);
    expect(rwaveDetected(inManual(), INPUT, 1000, 1000).state.manual?.sync.rwavePeaks).toEqual([]);
  });

  it("D3-SYN-013 arming needs sync on, a stored charge and no earlier arming", () => {
    expect(armShock(inManual(), 0).state.manual?.sync.armed).toBeUndefined();
    const on = confirmSync(inManual(), 0).state;
    expect(armShock(on, 0).state).toBe(on);
    const armed = pressShock(syncCharged(), INPUT, 4000).state;
    expect(armShock(armed, 5000).state).toBe(armed);
  });

  it("D3-SYN-015 an armed attempt without a stored charge only ends", () => {
    const armed = pressShock(syncCharged(), INPUT, 4000).state;
    const gone = { ...armed, charge: undefined };
    expect(deliverArmed(gone, INPUT, 5000).state.manual?.sync.armed).toBeUndefined();
    expect(deliverArmed(inManual(), INPUT, 5000).effects).toEqual([]);
  });
});
