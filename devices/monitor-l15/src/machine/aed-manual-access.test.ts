import { describe, expect, it } from "vitest";

import {
  advisoryMachineWith,
  aedMachineWith,
  dialogOf,
  pressDial,
  rotateDial,
} from "./aed-options-rig.test-support.js";
import {
  analyseToShockAdvised,
  chargeUpAed,
  forgetEffects,
  inAed,
  logTexts,
  messagesOf,
  padsOff,
  pressAnalyze,
} from "./aed-rig.test-support.js";
import { snapshotOf } from "./harness.test-support.js";
import { inMetronome } from "./metronome-rig.test-support.js";
import { inManual, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The controls that ask for the Manual mode in the AED protocol (L15-AED-060). */
const ACCESS_CONTROLS = ["energyUp", "energyDown", "charge", "pacer"] as const;

/** A device in AED mode whose Manual access is `aedDirect`. */
function direct(rhythm = "vf"): Harness {
  return aedMachineWith(rhythm, {}, { manualAccess: "aedDirect" });
}

/** A device in AED mode whose Manual access is confirmed once. */
function confirmOnce(rhythm = "vf"): Harness {
  return aedMachineWith(rhythm, {}, { manualAccess: "aedConfirmOnce" });
}

/** A device in AED mode whose Manual access asks for the passcode `1234`. */
function passcode(
  access: "aedPasscodeOnce" | "aedPasscodeAlways" = "aedPasscodeAlways",
  rhythm = "vf",
): Harness {
  return aedMachineWith(rhythm, { passcode: "1234" }, { manualAccess: access });
}

/** Enters a code in the open passcode dialog: every digit is turned up and accepted. */
function enterCode(harness: Harness, code: string): void {
  for (const char of code) {
    for (let step = 0; step < Number(char); step += 1) {
      rotateDial(harness, 1);
    }
    pressDial(harness);
  }
}

describe("Manual mode at once (manualDirect, aedDirect)", () => {
  it.each(ACCESS_CONTROLS)(
    "TH051 L15-AED-061 L15-AED-066 %s asks for Manual mode and enters it at once with aedDirect",
    (control) => {
      const harness = direct();
      forgetEffects(harness);
      tap(harness, control);
      expect(inManual(harness, "idle")).toBe(true);
      expect(snapshotOf(harness).context.mode).toBe("manual");
      expect(dialogOf(harness)).toBeUndefined();
      expect(logTexts(harness)).toContain("Manual mode");
    },
  );

  it("TH051 L15-AED-060 OQ-316 the pressed key does nothing more: the energy is the pads default energy", () => {
    const harness = aedMachineWith(
      "vf",
      {},
      { manualAccess: "aedDirect", padsDefaultEnergyJ: 150 },
    );
    forgetEffects(harness);
    tap(harness, "energyUp");
    expect(snapshotOf(harness).context.settings.energyJ).toBe(150);
    expect(inManual(harness, "idle")).toBe(true);
    expect(harness.actions).toEqual([]);
  });

  it("TH051 L15-AED-061 OQ-316 a manual energy protocol gives the energy of the shock number", () => {
    const harness = aedMachineWith(
      "vf",
      {},
      { manualAccess: "aedDirect", energyProtocolJ: [100, 150, 200] },
    );
    tap(harness, "charge");
    expect(snapshotOf(harness).context.settings.energyJ).toBe(100);
  });

  it("TH051 L15-AED-061 manualDirect enters Manual mode at once as well", () => {
    const harness = aedMachineWith("vf", {}, { manualAccess: "manualDirect" });
    tap(harness, "analyze");
    expect(inAed(harness, "analyzing")).toBe(true);
    tap(harness, "charge");
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH051 L15-AED-065 a charge is disarmed without display, an event or a voice", () => {
    const harness = direct();
    analyseToShockAdvised(harness);
    chargeUpAed(harness);
    expect(inAed(harness, "charged")).toBe(true);
    forgetEffects(harness);
    tap(harness, "energyUp");
    expect(inManual(harness, "idle")).toBe(true);
    expect(messagesOf(harness)).not.toContain("disarming");
    expect(logTexts(harness)).not.toContain("Charge removed");
    expect(harness.stoppedTones).toContain("tone-charged");
    expect(snapshotOf(harness).context.therapy.chargedAtMs).toBeUndefined();
    expect(harness.voices).toEqual([]);
  });

  it("TH051 L15-AED-065 a charge that is still running stops with its tone", () => {
    const harness = direct();
    analyseToShockAdvised(harness);
    harness.clock.advanceBy(1000);
    forgetEffects(harness);
    tap(harness, "pacer");
    expect(inManual(harness, "idle")).toBe(true);
    expect(harness.stoppedTones).toContain("tone-charging");
    expect(snapshotOf(harness).context.therapy.chargeStartedAtMs).toBeUndefined();
  });

  it("TH051 L15-AED-065 the metronome of a CPR interval runs on in Manual mode", () => {
    const harness = direct();
    analyseToShockAdvised(harness);
    chargeUpAed(harness);
    tap(harness, "shock");
    harness.clock.advanceBy(2500 + 400);
    expect(inAed(harness, "cprCountdown")).toBe(true);
    expect(inMetronome(harness, "compressions")).toBe(true);
    tap(harness, "energyUp");
    expect(inManual(harness, "idle")).toBe(true);
    expect(inMetronome(harness, "compressions")).toBe(true);
  });

  it("TH051 L15-AED-060 the voice of the Manual mode is not said (OQ-281)", () => {
    const harness = direct();
    forgetEffects(harness);
    tap(harness, "energyUp");
    expect(harness.voices).toEqual([]);
  });

  it("TH051 L15-AED-061 L15-AED-075 advisory monitoring asks for the Manual mode in the same way", () => {
    const harness = advisoryMachineWith({}, { manualAccess: "aedDirect" });
    tap(harness, "charge");
    expect(inManual(harness, "idle")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("manual");
    expect(messagesOf(harness)).not.toContain("advisoryMonitoring");
  });
});

describe("the confirmation dialog (aedConfirmOnce, aedConfirmAlways)", () => {
  it.each(ACCESS_CONTROLS)(
    "TH052 L15-AED-062 %s opens the confirmation with No highlighted",
    (control) => {
      const harness = confirmOnce();
      tap(harness, control);
      expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "no" });
      expect(inAed(harness, "pushAnalyze")).toBe(true);
    },
  );

  it("TH052 L15-AED-062 the AED timers keep running under the dialog (OQ-042, OQ-315)", () => {
    const harness = confirmOnce();
    pressAnalyze(harness);
    tap(harness, "energyUp");
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "shockAdvised")).toBe(true);
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "no" });
  });

  it("TH055 L15-AED-062 OQ-313 the dial moves the highlight between Yes and No", () => {
    const harness = confirmOnce();
    tap(harness, "energyUp");
    rotateDial(harness, -1);
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "yes" });
    rotateDial(harness, -1);
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "yes" });
    rotateDial(harness, 1);
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "no" });
  });

  it("TH056 L15-AED-062 L15-AED-066 pressing the dial on Yes enters Manual mode and remembers the access", () => {
    const harness = confirmOnce();
    tap(harness, "energyUp");
    rotateDial(harness, -1);
    forgetEffects(harness);
    pressDial(harness);
    expect(inManual(harness, "idle")).toBe(true);
    expect(dialogOf(harness)).toBeUndefined();
    expect(snapshotOf(harness).context.therapy.manualAccessConfirmed).toBe(true);
    expect(logTexts(harness)).toContain("Manual mode");
  });

  it("TH057 L15-AED-062 pressing the dial on No closes the dialog and the AED panel shows again", () => {
    const harness = confirmOnce();
    tap(harness, "charge");
    pressDial(harness);
    expect(dialogOf(harness)).toBeUndefined();
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("aed");
  });

  it("TH057 L15-AED-062 pressing the dial on No does not disarm a charge", () => {
    const harness = confirmOnce();
    analyseToShockAdvised(harness);
    chargeUpAed(harness);
    tap(harness, "energyUp");
    pressDial(harness);
    expect(dialogOf(harness)).toBeUndefined();
    expect(inAed(harness, "charged")).toBe(true);
  });

  it("TH051 L15-AED-067 aedConfirmOnce asks no more once it was confirmed since the power on", () => {
    const harness = confirmOnce();
    tap(harness, "energyUp");
    rotateDial(harness, -1);
    pressDial(harness);
    expect(inManual(harness, "idle")).toBe(true);
    tap(harness, "analyze");
    expect(inAed(harness, "analyzing")).toBe(true);
    tap(harness, "energyUp");
    expect(inManual(harness, "idle")).toBe(true);
    expect(dialogOf(harness)).toBeUndefined();
  });

  it("TH052 L15-AED-067 No does not count as confirmed", () => {
    const harness = confirmOnce();
    tap(harness, "energyUp");
    pressDial(harness);
    tap(harness, "energyUp");
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "no" });
  });

  it("TH052 L15-AED-067 aedConfirmAlways asks at every request", () => {
    const harness = aedMachineWith("vf", {}, { manualAccess: "aedConfirmAlways" });
    tap(harness, "energyUp");
    rotateDial(harness, -1);
    pressDial(harness);
    expect(inManual(harness, "idle")).toBe(true);
    tap(harness, "analyze");
    tap(harness, "energyUp");
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "no" });
  });

  it("TH052 L15-AED-062 L15-AED-075 advisory monitoring shows the confirmation too", () => {
    const harness = advisoryMachineWith({}, { manualAccess: "aedConfirmOnce" });
    tap(harness, "pacer");
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "no" });
    pressDial(harness);
    expect(dialogOf(harness)).toBeUndefined();
    expect(snapshotOf(harness).matches({ on: { therapy: "advisory" } })).toBe(true);
  });

  it("TH052 L15-AED-062 the other controls have no effect while the dialog is open", () => {
    const harness = confirmOnce();
    tap(harness, "energyUp");
    forgetEffects(harness);
    for (const control of ["analyze", "cpr", "lead", "size", "options", "sync"] as const) {
      tap(harness, control);
    }
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(snapshotOf(harness).context.menu).toBeUndefined();
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "no" });
    expect(harness.voices).toEqual([]);
  });

  it("TH052 L15-AED-062 the speed dial does not move the outline while the dialog is open", () => {
    const harness = confirmOnce();
    tap(harness, "energyUp");
    rotateDial(harness, 1);
    expect(snapshotOf(harness).context.outline).toBeUndefined();
  });

  it("TH052 L15-AED-062 SHOCK has no effect under the dialog and CHARGE and ENERGY SELECT do not ask twice", () => {
    const harness = confirmOnce();
    analyseToShockAdvised(harness);
    chargeUpAed(harness);
    tap(harness, "energyUp");
    tap(harness, "shock");
    tap(harness, "charge");
    expect(inAed(harness, "charged")).toBe(true);
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "no" });
  });

  it("TH052 L15-AED-062 OQ-315 the pads coming off under the dialog still change the prompt", () => {
    const harness = confirmOnce();
    tap(harness, "energyUp");
    padsOff(harness);
    expect(inAed(harness, "connectElectrodes")).toBe(true);
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "no" });
  });

  it("L15-AED-062 scripted protocol: confirmation of the Manual mode from an analysis and back", () => {
    const harness = confirmOnce();
    pressAnalyze(harness);
    harness.clock.advanceBy(1000);
    tap(harness, "energyUp");
    expect(dialogOf(harness)?.kind).toBe("confirm");
    pressDial(harness);
    expect(dialogOf(harness)).toBeUndefined();
    harness.clock.advanceBy(4400);
    expect(inAed(harness, "shockAdvised")).toBe(true);
    tap(harness, "charge");
    rotateDial(harness, -1);
    pressDial(harness);
    expect(inManual(harness, "idle")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("manual");
    expect(messagesOf(harness)).not.toContain("disarming");
  });
});

describe("the passcode dialog (aedPasscodeOnce, aedPasscodeAlways)", () => {
  it("TH053 L15-AED-063 ENERGY SELECT opens the passcode entry with 0000 and attempt 1", () => {
    const harness = passcode();
    tap(harness, "energyUp");
    expect(dialogOf(harness)).toEqual({
      kind: "passcode",
      accepted: [],
      digit: 0,
      attempt: 1,
      incorrect: false,
    });
    expect(inAed(harness, "pushAnalyze")).toBe(true);
  });

  it("TH058 L15-AED-063 OQ-313 the dial changes the active digit from 0 to 9 and around", () => {
    const harness = passcode();
    tap(harness, "charge");
    rotateDial(harness, -1);
    expect(dialogOf(harness)).toMatchObject({ digit: 9 });
    rotateDial(harness, 1);
    expect(dialogOf(harness)).toMatchObject({ digit: 0 });
    rotateDial(harness, 1);
    expect(dialogOf(harness)).toMatchObject({ digit: 1 });
  });

  it("TH059 L15-AED-063 pressing the dial accepts a digit that is not the last one", () => {
    const harness = passcode();
    tap(harness, "charge");
    enterCode(harness, "123");
    expect(dialogOf(harness)).toEqual({
      kind: "passcode",
      accepted: [1, 2, 3],
      digit: 0,
      attempt: 1,
      incorrect: false,
    });
  });

  it("TH060 L15-AED-063 L15-AED-066 the right code enters Manual mode and remembers the access", () => {
    const harness = passcode();
    tap(harness, "charge");
    forgetEffects(harness);
    enterCode(harness, "1234");
    expect(inManual(harness, "idle")).toBe(true);
    expect(dialogOf(harness)).toBeUndefined();
    expect(snapshotOf(harness).context.therapy.manualAccessConfirmed).toBe(true);
    expect(logTexts(harness)).toContain("Manual mode");
  });

  it("TH061 L15-AED-063 OQ-314 a wrong code resets the digits and shows Incorrect--Try again", () => {
    const harness = passcode();
    tap(harness, "charge");
    enterCode(harness, "1235");
    expect(dialogOf(harness)).toEqual({
      kind: "passcode",
      accepted: [],
      digit: 0,
      attempt: 2,
      incorrect: true,
    });
    expect(inAed(harness, "pushAnalyze")).toBe(true);
  });

  it("TH061 L15-AED-063 OQ-314 the message goes when the first digit of the next attempt is accepted", () => {
    const harness = passcode();
    tap(harness, "charge");
    enterCode(harness, "1235");
    enterCode(harness, "1");
    expect(dialogOf(harness)).toMatchObject({ accepted: [1], incorrect: false, attempt: 2 });
  });

  it("TH060 L15-AED-063 the right code at the second attempt enters Manual mode", () => {
    const harness = passcode();
    tap(harness, "charge");
    enterCode(harness, "0000");
    enterCode(harness, "1234");
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH062 L15-AED-063 OQ-314 the third wrong code closes the dialog with Access Denied for 3 s", () => {
    const harness = passcode();
    tap(harness, "charge");
    enterCode(harness, "0000");
    enterCode(harness, "1111");
    expect(dialogOf(harness)).toMatchObject({ attempt: 3 });
    enterCode(harness, "2222");
    expect(dialogOf(harness)).toBeUndefined();
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(messagesOf(harness)).toContain("accessDenied");
    harness.clock.advanceBy(2999);
    expect(messagesOf(harness)).toContain("accessDenied");
    harness.clock.advanceBy(1);
    expect(messagesOf(harness)).not.toContain("accessDenied");
  });

  it("TH053 L15-AED-067 aedPasscodeOnce asks no more once the code was entered", () => {
    const harness = passcode("aedPasscodeOnce");
    tap(harness, "pacer");
    enterCode(harness, "1234");
    expect(inManual(harness, "idle")).toBe(true);
    tap(harness, "analyze");
    tap(harness, "charge");
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH053 L15-AED-067 aedPasscodeAlways asks at every request", () => {
    const harness = passcode("aedPasscodeAlways");
    tap(harness, "pacer");
    enterCode(harness, "1234");
    tap(harness, "analyze");
    tap(harness, "charge");
    expect(dialogOf(harness)?.kind).toBe("passcode");
  });

  it("TH053 L15-AED-063 the other controls have no effect while the passcode entry is open", () => {
    const harness = passcode();
    tap(harness, "charge");
    tap(harness, "analyze");
    tap(harness, "energyUp");
    expect(inAed(harness, "pushAnalyze")).toBe(true);
    expect(dialogOf(harness)).toMatchObject({ kind: "passcode", accepted: [] });
  });

  it("L15-AED-063 scripted protocol: a wrong code, the right code and the Manual mode from advisory monitoring", () => {
    const harness = advisoryMachineWith({ passcode: "4711" }, { manualAccess: "aedPasscodeOnce" });
    tap(harness, "energyDown");
    enterCode(harness, "4710");
    expect(dialogOf(harness)).toMatchObject({ incorrect: true, attempt: 2 });
    enterCode(harness, "4711");
    expect(inManual(harness, "idle")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("manual");
    tap(harness, "analyze");
    expect(snapshotOf(harness).context.mode).toBe("aed");
  });
});

describe("Manual mode disabled (aedRestricted)", () => {
  it.each(ACCESS_CONTROLS)(
    "TH054 L15-AED-064 OQ-314 %s shows Manual Mode Disabled for 3 s with the alert tone",
    (control) => {
      const harness = aedMachineWith("vf", {}, { manualAccess: "aedRestricted" });
      forgetEffects(harness);
      tap(harness, control);
      expect(inAed(harness, "pushAnalyze")).toBe(true);
      expect(messagesOf(harness)).toContain("manualModeDisabled");
      expect(harness.tones).toEqual(["tone-alert"]);
      expect(dialogOf(harness)).toBeUndefined();
      harness.clock.advanceBy(3000);
      expect(messagesOf(harness)).not.toContain("manualModeDisabled");
    },
  );

  it("TH054 L15-AED-064 the AED protocol goes on: the analysis is not disturbed", () => {
    const harness = aedMachineWith("vf", {}, { manualAccess: "aedRestricted" });
    pressAnalyze(harness);
    tap(harness, "charge");
    harness.clock.advanceBy(5400);
    expect(inAed(harness, "shockAdvised")).toBe(true);
  });
});
