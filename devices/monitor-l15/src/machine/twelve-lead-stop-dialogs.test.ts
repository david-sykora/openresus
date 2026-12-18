import { describe, expect, it } from "vitest";

import { dialogOf } from "./aed-options-rig.test-support.js";
import { ADVISORY_PROFILE, aedMachine } from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { inView, pacerOf, pacingNow } from "./pacer-rig.test-support.js";
import { inSyncDischarge, qrs, syncMachine } from "./sync-rig.test-support.js";
import { chargeUp, inManual, tap } from "./therapy-rig.test-support.js";
import {
  acquisitionIs,
  completeTwelveLead,
  openMenuOf,
  patientMoves,
  pressDial,
  pressTwelveLead,
  startAcquisition,
  turnDial,
  twelveLeadMachine,
  twelveLeadMessages,
  twelveLeadOf,
  withTwelveLeadCable,
} from "./twelve-lead-rig.test-support.js";

import type { SetupProfile } from "../setup-profile.js";
import type { ControlId } from "./events.js";
import type { Harness } from "./harness.test-support.js";

type ManualAccess = SetupProfile["manual"]["manualAccess"];

/** Advisory monitoring on a 12-lead cable with a Manual access setting (the profile of the rig asks to confirm once). */
function advisoryWith(manualAccess: ManualAccess): Harness {
  const harness = aedMachine(withTwelveLeadCable(), {
    setup: {
      ...ADVISORY_PROFILE,
      manual: { ...ADVISORY_PROFILE.manual, manualAccess },
    },
  });
  harness.clock.advanceBy(3000);
  return harness;
}

/** The keys that ask for the Manual mode in advisory monitoring (TH051 to TH054). */
const ACCESS_KEYS: readonly ControlId[] = ["charge", "energyUp", "energyDown", "pacer"];

/** A pacer that is on, closed to its line, on a 12-lead cable. */
function pacerOnLine(): Harness {
  const harness = pacingNow(withTwelveLeadCable());
  tap(harness, "home");
  return harness;
}

describe("a Manual access dialog during the prompts (AQ17, OQ-362, TH052, TH053)", () => {
  it.each(ACCESS_KEYS)(
    "L15-L12-013 AQ17 X16 OQ-362 %s in advisory monitoring opens the confirmation: the 12-lead stops and the dialog holds the dial",
    (control) => {
      const harness = advisoryWith("aedConfirmOnce");
      pressTwelveLead(harness);
      harness.clock.advanceBy(1000);
      expect(openMenuOf(harness)).toBe("twelveLeadAge");
      tap(harness, control);
      expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "no" });
      expect(acquisitionIs(harness, "idle")).toBe(true);
      expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
      expect(openMenuOf(harness)).toBeUndefined();
      turnDial(harness, -1);
      expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "yes" });
      expect(twelveLeadOf(harness).shownAge).toBeUndefined();
    },
  );

  it("L15-L12-013 AQ17 OQ-362 CHARGE opens the passcode dialog in the sex prompt and stops the 12-lead", () => {
    const harness = advisoryWith("aedPasscodeOnce");
    pressTwelveLead(harness);
    harness.clock.advanceBy(1000);
    pressDial(harness);
    expect(acquisitionIs(harness, "sex")).toBe(true);
    tap(harness, "charge");
    expect(dialogOf(harness)?.kind).toBe("passcode");
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
  });

  it("L15-L12-013 AQ17 OQ-362 CHARGE before the age prompt opens stops the 12-lead and no prompt opens over the dialog", () => {
    const harness = advisoryWith("aedConfirmOnce");
    pressTwelveLead(harness);
    tap(harness, "charge");
    expect(dialogOf(harness)?.kind).toBe("confirm");
    harness.clock.advanceBy(5000);
    expect(openMenuOf(harness)).toBeUndefined();
    expect(acquisitionIs(harness, "idle")).toBe(true);
  });

  it.each(["aedDirect", "aedRestricted"] as const)(
    "L15-L12-013 OQ-362 CHARGE with the Manual access %s opens no dialog: a prompt that shows stays and the 12-lead goes on",
    (access) => {
      const harness = advisoryWith(access);
      pressTwelveLead(harness);
      harness.clock.advanceBy(1000);
      tap(harness, "charge");
      expect(dialogOf(harness)).toBeUndefined();
      expect(acquisitionIs(harness, "age.open")).toBe(true);
      expect(openMenuOf(harness)).toBe("twelveLeadAge");
    },
  );

  it("L15-L12-013 PR01 PRINT does not stop the 12-lead while a dialog of the Manual access is open", () => {
    const harness = advisoryWith("aedConfirmOnce");
    startAcquisition(harness);
    tap(harness, "charge");
    expect(dialogOf(harness)?.kind).toBe("confirm");
    tap(harness, "print");
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["acquiringTwelveLead"]);
    expect(openMenuOf(harness)).toBeUndefined();
    expect(dialogOf(harness)?.kind).toBe("confirm");
    harness.clock.advanceBy(11_000 + 1200);
    expect(harness.twelveLeadRecords).toHaveLength(1);
  });

  it("L15-L12-013 X19 a change from advisory monitoring to Manual mode does not stop the 12-lead", () => {
    const harness = advisoryWith("aedConfirmOnce");
    startAcquisition(harness);
    tap(harness, "charge");
    turnDial(harness, -1);
    pressDial(harness);
    expect(inManual(harness, "idle")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("manual");
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    patientMoves(harness);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    pressTwelveLead(harness);
    harness.clock.advanceBy(1200);
    expect(harness.twelveLeadRecords).toHaveLength(1);
    expect(twelveLeadMessages(harness)).toEqual([]);
  });
});

describe("RATE and CURRENT on the pacer line during the prompts (AQ17, X16, PC11)", () => {
  const KEYS: readonly ControlId[] = ["rateUp", "rateDown", "currentUp", "currentDown"];

  function bringToPromptState(harness: Harness, state: "opening" | "open" | "sex"): void {
    pressTwelveLead(harness);
    if (state !== "opening") {
      harness.clock.advanceBy(1000);
    }
    if (state === "sex") {
      pressDial(harness);
    }
  }

  it.each(
    KEYS.flatMap((key) => (["opening", "open", "sex"] as const).map((s) => [key, s] as const)),
  )(
    "L15-L12-013 AQ17 X16 PC11 OQ-362 %s with the pacer line showing in the %s state opens the pacing dialog and stops the 12-lead",
    (key, state) => {
      const harness = pacerOnLine();
      bringToPromptState(harness, state);
      expect(inView(harness, "dialog")).toBe(false);
      tap(harness, key);
      expect(inView(harness, "dialog")).toBe(true);
      expect(acquisitionIs(harness, "idle")).toBe(true);
      expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
      expect(openMenuOf(harness)).toBeUndefined();
      harness.clock.advanceBy(60_000);
      expect(acquisitionIs(harness, "idle")).toBe(true);
      expect(openMenuOf(harness)).toBeUndefined();
      expect(harness.twelveLeadRecords).toHaveLength(0);
    },
  );

  it("L15-L12-013 PC11 the dial after the stop changes the pacing dialog, not a hidden age", () => {
    const harness = pacerOnLine();
    bringToPromptState(harness, "open");
    tap(harness, "rateUp");
    const rateBefore = pacerOf(harness).rateBpm;
    turnDial(harness, 1);
    expect(pacerOf(harness).rateBpm).toBe(rateBefore + 5);
    expect(twelveLeadOf(harness).shownAge).toBeUndefined();
    send(harness, { type: "dial.press" });
    expect(acquisitionIs(harness, "idle")).toBe(true);
  });

  it("L15-L12-013 PC11 RATE does not stop an acquisition that runs", () => {
    const harness = pacerOnLine();
    startAcquisition(harness);
    tap(harness, "rateUp");
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
  });

  it("L15-L12-013 PC11 RATE with the pacer off does not stop the prompts", () => {
    const harness = advisoryWith("aedDirect");
    pressTwelveLead(harness);
    harness.clock.advanceBy(1000);
    tap(harness, "rateUp");
    expect(acquisitionIs(harness, "age.open")).toBe(true);
  });
});

describe("12-LEAD, ANALYZE and the dialogs of the Manual access (AQ18, OQ-373, TH052, TH053)", () => {
  /** Advisory monitoring with the dialog open on the home screen. */
  function underDialog(access: ManualAccess, stored: boolean): Harness {
    const harness = advisoryWith(access);
    if (stored) {
      startAcquisition(harness);
      completeTwelveLead(harness);
    }
    tap(harness, "charge");
    expect(dialogOf(harness)).not.toBeUndefined();
    return harness;
  }

  it.each([
    ["aedConfirmOnce", false],
    ["aedConfirmOnce", true],
    ["aedPasscodeAlways", false],
    ["aedPasscodeAlways", true],
  ] as const)(
    "L15-L12-001 AQ18 TH052 TH053 12-LEAD has no effect under the dialog of %s (age and sex stored: %s)",
    (access, stored) => {
      const harness = underDialog(access, stored);
      const tones = harness.tones.length;
      pressTwelveLead(harness);
      harness.clock.advanceBy(5000);
      expect(acquisitionIs(harness, "idle")).toBe(true);
      expect(openMenuOf(harness)).toBeUndefined();
      expect(twelveLeadMessages(harness)).toEqual([]);
      expect(harness.tones).toHaveLength(tones);
      expect(dialogOf(harness)).not.toBeUndefined();
    },
  );

  it("L15-L12-001 AQ18 TH055 the speed dial still moves Yes and No after a 12-LEAD press under the confirmation", () => {
    const harness = underDialog("aedConfirmOnce", false);
    pressTwelveLead(harness);
    harness.clock.advanceBy(1000);
    turnDial(harness, -1);
    expect(dialogOf(harness)).toEqual({ kind: "confirm", selected: "yes" });
    expect(twelveLeadOf(harness).shownAge).toBeUndefined();
  });

  it("L15-L12-001 AQ03 12-LEAD acts again once the dialog is closed", () => {
    const harness = underDialog("aedConfirmOnce", false);
    pressDial(harness);
    expect(dialogOf(harness)).toBeUndefined();
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "age.opening")).toBe(true);
  });

  it("L15-L12-013 OQ-373 ANALYZE under the dialog has no effect and does not stop a running 12-lead", () => {
    const harness = advisoryWith("aedConfirmOnce");
    startAcquisition(harness);
    tap(harness, "charge");
    expect(dialogOf(harness)?.kind).toBe("confirm");
    tap(harness, "analyze");
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["acquiringTwelveLead"]);
    expect(dialogOf(harness)?.kind).toBe("confirm");
    expect(snapshotOf(harness).context.mode).toBe("advisory");
    harness.clock.advanceBy(11_000 + 1200);
    expect(harness.twelveLeadRecords).toHaveLength(1);
  });

  it("L15-L12-013 OQ-373 ANALYZE stops the 12-lead again once the dialog is closed", () => {
    const harness = advisoryWith("aedConfirmOnce");
    startAcquisition(harness);
    tap(harness, "charge");
    pressDial(harness);
    expect(dialogOf(harness)).toBeUndefined();
    tap(harness, "analyze");
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
  });

  it("L15-L12-005 AQ12 OQ-373 12-LEAD under the dialog does not accept noisy data; it does once the dialog is closed", () => {
    const harness = advisoryWith("aedConfirmOnce");
    startAcquisition(harness);
    patientMoves(harness);
    tap(harness, "charge");
    expect(dialogOf(harness)?.kind).toBe("confirm");
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    expect(twelveLeadOf(harness).noiseAccepted).toBe(false);
    pressDial(harness);
    expect(dialogOf(harness)).toBeUndefined();
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
  });
});

describe("12-LEAD and ANALYZE during the discharge display (OQ-374, SC-043, SC-047)", () => {
  /** Manual mode on the 12-lead cable, charged to 200 J; a 12-lead runs when `running`. */
  function charged(running: boolean): Harness {
    const harness = twelveLeadMachine();
    if (running) {
      startAcquisition(harness);
    }
    chargeUp(harness);
    return harness;
  }

  function discharging(harness: Harness): void {
    tap(harness, "shock");
    expect(inManual(harness, "discharge")).toBe(true);
  }

  it("L15-L12-013 OQ-374 ANALYZE during the discharge has no effect and does not stop a running 12-lead", () => {
    const harness = charged(true);
    discharging(harness);
    tap(harness, "analyze");
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["acquiringTwelveLead"]);
    expect(snapshotOf(harness).context.mode).toBe("manual");
  });

  it("L15-L12-013 OQ-374 ANALYZE stops the 12-lead again once the discharge display is over", () => {
    const harness = charged(true);
    discharging(harness);
    harness.clock.advanceBy(300);
    expect(inManual(harness, "discharge")).toBe(false);
    tap(harness, "analyze");
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadStopped"]);
  });

  it("L15-L12-001 AQ18 OQ-374 12-LEAD during the discharge starts no 12-lead; it does once the display is over", () => {
    const harness = charged(false);
    discharging(harness);
    pressTwelveLead(harness);
    harness.clock.advanceBy(100);
    expect(acquisitionIs(harness, "idle")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual([]);
    harness.clock.advanceBy(300);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "age.opening")).toBe(true);
  });

  it("L15-L12-005 AQ12 OQ-374 12-LEAD during the discharge does not accept noisy data", () => {
    const harness = charged(true);
    patientMoves(harness);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    discharging(harness);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "noisy")).toBe(true);
    harness.clock.advanceBy(300);
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "analyzing")).toBe(true);
  });

  it("L15-L12-013 OQ-374 ANALYZE and 12-LEAD during the synchronised discharge have no effect", () => {
    const harness = syncMachine(withTwelveLeadCable());
    startAcquisition(harness);
    chargeUp(harness);
    harness.clock.advanceBy(100);
    send(harness, { type: "press.shock" });
    qrs(harness, 0);
    expect(inSyncDischarge(harness)).toBe(true);
    tap(harness, "analyze");
    pressTwelveLead(harness);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["acquiringTwelveLead"]);
  });
});
