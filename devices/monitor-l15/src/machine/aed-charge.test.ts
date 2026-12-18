import { describe, expect, it } from "vitest";

import {
  AED_PROFILE,
  CHARGE_200_TIME_MS,
  aedMachineInRhythm,
  analyseToShockAdvised,
  forgetEffects,
  inAed,
  logTexts,
  messagesOf,
  padsOff,
  voicesOf,
} from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** A device in `aed.shockAdvised` for ventricular fibrillation. */
function shockAdvised(): Harness {
  const harness = aedMachineInRhythm("vf");
  analyseToShockAdvised(harness);
  return harness;
}

/** A device in `aed.charged`. */
function charged(): Harness {
  const harness = shockAdvised();
  harness.clock.advanceBy(CHARGE_200_TIME_MS + 1000);
  return harness;
}

function shockLedFlashes(harness: Harness): boolean {
  return ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "shock").flash !== undefined;
}

describe("the charge of the AED protocol", () => {
  it("TH036 L15-AED-016 the charge to 200 J ends after 5.7 s and the charging tone stops (Timings)", () => {
    const harness = shockAdvised();
    harness.clock.advanceBy(CHARGE_200_TIME_MS - 1);
    expect(inAed(harness, "shockAdvised")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "chargeComplete")).toBe(true);
    expect(harness.stoppedTones).toContain("tone-charging");
    expect(snapshotOf(harness).context.therapy.chargeTargetJ).toBe(200);
  });

  it("TH037 L15-AED-017 Stand clear follows 1.0 s after the charge is complete (Timings)", () => {
    const harness = shockAdvised();
    harness.clock.advanceBy(CHARGE_200_TIME_MS);
    forgetEffects(harness);
    harness.clock.advanceBy(999);
    expect(inAed(harness, "chargeComplete")).toBe(true);
    expect(harness.voices).toEqual([]);
    expect(shockLedFlashes(harness)).toBe(false);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "charged")).toBe(true);
    expect(harness.voices).toEqual(["voice-stand-clear-shock"]);
    expect(harness.tones).toEqual(["tone-charged"]);
    expect(shockLedFlashes(harness)).toBe(true);
  });

  it("TH037 L15-AED-017 the charged tone stays silent when the setup turns the shock tone off", () => {
    const harness = aedMachineInRhythm("vf", {
      setup: { ...AED_PROFILE, manual: { ...AED_PROFILE.manual, shockTone: false } },
    });
    analyseToShockAdvised(harness);
    harness.clock.advanceBy(CHARGE_200_TIME_MS + 1000);
    expect(harness.tones).not.toContain("tone-charged");
    expect(harness.voices).toContain("voice-stand-clear-shock");
  });

  it("TH042 L15-AED-018 SHOCK delivers 200 J at once, reports it and counts it", () => {
    const harness = charged();
    forgetEffects(harness);
    tap(harness, "shock");
    expect(inAed(harness, "energyDelivered")).toBe(true);
    expect(harness.actions).toEqual([
      {
        type: "defibrillate",
        energyJ: 200,
        synchronized: false,
        shockNumber: 1,
        at: expect.any(Number) as number,
      },
    ]);
    expect(logTexts(harness)).toEqual(["Shock 1, 200J"]);
    expect(harness.stoppedTones).toContain("tone-charged");
    expect(snapshotOf(harness).context.shockCount).toBe(1);
    expect(snapshotOf(harness).context.afterShock).toBe(true);
    expect(shockLedFlashes(harness)).toBe(false);
  });

  it("L15-AED-018 SHOCK does nothing before the charge is complete", () => {
    const harness = shockAdvised();
    tap(harness, "shock");
    expect(inAed(harness, "shockAdvised")).toBe(true);
    harness.clock.advanceBy(CHARGE_200_TIME_MS);
    tap(harness, "shock");
    expect(inAed(harness, "chargeComplete")).toBe(true);
    expect(harness.actions.filter((action) => action.type === "defibrillate")).toEqual([]);
  });
});

describe("what disarms the charge of the AED protocol", () => {
  it("TH038 L15-AED-019 the speed dial disarms while charging, with Disarming... for 3 s (Timings)", () => {
    const harness = shockAdvised();
    forgetEffects(harness);
    send(harness, { type: "dial.press" });
    expect(inAed(harness, "disarming")).toBe(true);
    expect(messagesOf(harness)).toContain("disarming");
    expect(logTexts(harness)).toEqual(["Charge removed"]);
    expect(harness.stoppedTones).toContain("tone-charging");
    harness.clock.advanceBy(2999);
    expect(inAed(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(messagesOf(harness)).not.toContain("disarming");
    expect(voicesOf(harness, "voice-push-analyze")).toHaveLength(1);
  });

  it("TH038 L15-AED-019 the speed dial disarms at the charge complete and when charged", () => {
    const complete = shockAdvised();
    complete.clock.advanceBy(CHARGE_200_TIME_MS);
    send(complete, { type: "dial.press" });
    expect(inAed(complete, "disarming")).toBe(true);
    const done = charged();
    send(done, { type: "dial.press" });
    expect(inAed(done, "disarming")).toBe(true);
    expect(done.stoppedTones).toContain("tone-charged");
    expect(shockLedFlashes(done)).toBe(false);
  });

  it("TH039 L15-AED-019 the charge is removed 60 s after the charge is complete (Timings)", () => {
    const harness = shockAdvised();
    harness.clock.advanceBy(CHARGE_200_TIME_MS);
    harness.clock.advanceBy(59_999);
    expect(inAed(harness, "charged")).toBe(true);
    forgetEffects(harness);
    harness.clock.advanceBy(1);
    expect(inAed(harness, "disarming")).toBe(true);
    expect(logTexts(harness)).toEqual(["Charge removed"]);
    expect(harness.stoppedTones).toContain("tone-charged");
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
  });

  it("TH040 L15-AED-019 pads off while charging: Disarming... and then Connect electrodes", () => {
    const harness = shockAdvised();
    padsOff(harness);
    expect(inAed(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("TH040 L15-AED-019 pads off when charged: Disarming... and then Connect electrodes", () => {
    const harness = charged();
    padsOff(harness);
    expect(inAed(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
  });

  it("TH026 L15-AED-011 the cable is lost while charging: Disarming... and then Connect cable", () => {
    const harness = shockAdvised();
    send(harness, { type: "server.cableFault" });
    expect(inAed(harness, "disarming")).toBe(true);
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "connectCable")).toBe(true);
  });

  it("TH028 L15-AED-019 pads or cable lost during Disarming... only change the prompt that follows", () => {
    const pads = shockAdvised();
    send(pads, { type: "dial.press" });
    padsOff(pads);
    expect(inAed(pads, "disarming")).toBe(true);
    pads.clock.advanceBy(3000);
    expect(inAed(pads, "connectElectrodes")).toBe(true);
    const cable = shockAdvised();
    send(cable, { type: "dial.press" });
    send(cable, { type: "server.cableFault" });
    expect(inAed(cable, "disarming")).toBe(true);
    cable.clock.advanceBy(3000);
    expect(inAed(cable, "connectCable")).toBe(true);
  });

  it("TH041 L15-AED-019 the prompt after Disarming... is the one the pads and the cable give", () => {
    const harness = shockAdvised();
    send(harness, { type: "dial.press" });
    padsOff(harness);
    send(harness, { type: "server.cableFault" });
    harness.clock.advanceBy(3000);
    expect(inAed(harness, "connectCable")).toBe(true);
  });
});
