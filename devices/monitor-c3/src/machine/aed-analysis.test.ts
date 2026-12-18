import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import {
  ASYSTOLE_PATIENT,
  FINE_VF_PATIENT,
  NON_SHOCKABLE,
  SHOCKABLE,
  actionsOfType,
  aedInstructionOf,
  aedOf,
  analysisRig,
  changePatient,
  startedVoices,
} from "./aed-rig.test-support.js";
import { click, profileWith, send, snapshotOf } from "./harness.test-support.js";
import { logTexts, startedTones, stoppedTones, therapyOf } from "./manual-rig.test-support.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { Harness } from "./harness.test-support.js";

function displayOf(harness: Harness): ReturnType<typeof therapyDisplayOf> {
  return therapyDisplayOf(snapshotOf(harness), harness.clock.now());
}

function raised(harness: Harness, type: string): number {
  return harness.events.filter((event) => event === type).length;
}

describe("starting the analysis", () => {
  it("C3-AED-033 C3-AED-081 AE11 the Analyse key in aed.pressAnalyse starts the analysis: instruction, selection, voice, CPR timer, pause, action and log", () => {
    const harness = analysisRig(SHOCKABLE, {
      setup: profileWith({ defib: { aedEnergyLocked: false } }),
    });
    const t0 = harness.clock.now();
    expect(aedOf(harness)).toMatchObject({ phase: "analysing", startedBy: "key", t0Ms: t0 });
    expect(aedInstructionOf(harness)).toBe("doNotTouch");
    expect(aedOf(harness).energySelecting).toBe(false);
    expect(displayOf(harness)).toMatchObject({ energyHighlighted: false, progressSteps: 0 });
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(raised(harness, "metronome.pause")).toBe(1);
    expect(actionsOfType(harness, "analysisStarted")).toEqual([
      { type: "analysisStarted", at: t0 },
    ]);
    expect(logTexts(harness).at(-1)).toBe("ECG analysis started");
  });

  it("C3-AED-033 OQ-792 SN01 the voice Do not touch patient. Analysing heart rhythm. starts 0.9 s after the press and not before", () => {
    const harness = analysisRig();
    harness.clock.advanceBy(899);
    expect(startedVoices(harness)).not.toContain("voice-do-not-touch-analysing");
    harness.clock.advanceBy(1);
    expect(startedVoices(harness).at(-1)).toBe("voice-do-not-touch-analysing");
  });

  it("C3-AED-054 CT01 CT02 the Analyse key starts the CPR timer when it is stopped and never restarts a running one", () => {
    const harness = analysisRig();
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    click(harness, "soft7");
    harness.clock.advanceBy(20_000);
    expect(therapyOf(harness).cpr.seconds).toBe(20);
    click(harness, "analyse");
    expect(aedOf(harness).phase).toBe("analysing");
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 20 });
  });

  it("C3-AED-019 the progress bar shows two twelfths at t0 + 0.2 s, one more each second and is full from t0 + 10.2 s", () => {
    const harness = analysisRig(ASYSTOLE_PATIENT);
    const steps = (): number | undefined => displayOf(harness)?.progressSteps;
    expect(steps()).toBe(0);
    harness.clock.advanceBy(199);
    expect(steps()).toBe(0);
    harness.clock.advanceBy(1);
    expect(steps()).toBe(2);
    harness.clock.advanceBy(999);
    expect(steps()).toBe(2);
    harness.clock.advanceBy(1);
    expect(steps()).toBe(3);
    harness.clock.advanceBy(3000);
    expect(steps()).toBe(6);
  });

  it("C3-AED-019 the progress bar is gone at the decision", () => {
    const harness = analysisRig(SHOCKABLE);
    harness.clock.advanceBy(8599);
    expect(displayOf(harness)?.progressSteps).toBe(10);
    harness.clock.advanceBy(1);
    expect(displayOf(harness)?.progressSteps).toBeUndefined();
  });

  it("C3-AED-019 C3-AED-035 in a long analysis the progress bar is full from t0 + 10.2 s until the decision at t0 + 12.6 s", () => {
    const harness = analysisRig(SHOCKABLE);
    harness.clock.advanceBy(4600);
    changePatient(harness, ASYSTOLE_PATIENT);
    harness.clock.advanceBy(5599);
    expect(displayOf(harness)?.progressSteps).toBe(11);
    harness.clock.advanceBy(1);
    expect(displayOf(harness)?.progressSteps).toBe(12);
    harness.clock.advanceBy(2399);
    expect(displayOf(harness)?.progressSteps).toBe(12);
    expect(aedOf(harness).phase).toBe("analysing");
  });
});

describe("the blocks and the decision", () => {
  it("C3-AED-035 C3-AED-036 AE13 AE15 AE16 all blocks shockable: charging from t0 + 5.2 s, the decision at t0 + 8.6 s, Deliver shock at t0 + 10.5 s", () => {
    const harness = analysisRig();
    const t0 = harness.clock.now();
    harness.clock.advanceBy(4599);
    expect(aedOf(harness)).toMatchObject({ phase: "analysing", blocks: [], charge: "none" });
    harness.clock.advanceBy(1);
    expect(aedOf(harness)).toMatchObject({ blocks: [true], charge: "pending" });
    harness.clock.advanceBy(599);
    expect(aedOf(harness).charge).toBe("pending");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).charge).toBe("charging");
    expect(aedOf(harness).chargeRun?.startedAtMs).toBe(t0 + 5200);
    harness.clock.advanceBy(3399);
    expect(aedOf(harness).phase).toBe("analysing");
    expect(actionsOfType(harness, "analysisDecided")).toEqual([]);
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("charging");
    expect(actionsOfType(harness, "analysisDecided")).toEqual([
      { type: "analysisDecided", decision: "shock", at: t0 + 8600 },
    ]);
    harness.clock.advanceBy(1899);
    expect(aedOf(harness).phase).toBe("charging");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("deliverShock");
  });

  it("C3-AED-035 AE14 blocks that differ give the decision at t0 + 12.6 s: shockable at the end", () => {
    const harness = analysisRig();
    harness.clock.advanceBy(4600);
    changePatient(harness, ASYSTOLE_PATIENT);
    harness.clock.advanceBy(4000);
    expect(aedOf(harness)).toMatchObject({ phase: "analysing", blocks: [true, false] });
    expect(actionsOfType(harness, "analysisDecided")).toEqual([]);
    changePatient(harness, SHOCKABLE);
    harness.clock.advanceBy(3999);
    expect(aedOf(harness).phase).toBe("analysing");
    harness.clock.advanceBy(1);
    expect(aedOf(harness)).toMatchObject({ phase: "deliverShock", blocks: [], charge: "charged" });
    expect(actionsOfType(harness, "analysisDecided").map((action) => action.decision)).toEqual([
      "shock",
    ]);
  });

  it("C3-AED-035 C3-AED-038 AE14 AE18 blocks that differ and a non-shockable end decide no shock at t0 + 12.6 s and discharge the charge", () => {
    const harness = analysisRig(SHOCKABLE, {
      setup: profileWith({ defib: { chargingToneAed: true } }),
    });
    harness.clock.advanceBy(4600);
    changePatient(harness, ASYSTOLE_PATIENT);
    harness.clock.advanceBy(8000);
    expect(aedOf(harness)).toMatchObject({ phase: "noShock", charge: "none", ready: false });
    expect(actionsOfType(harness, "analysisDecided").map((action) => action.decision)).toEqual([
      "noShock",
    ]);
    expect(startedTones(harness)).toEqual(["tone-charging"]);
    expect(stoppedTones(harness)).toEqual(["tone-charging"]);
    expect(displayOf(harness)?.chargeFraction).toBe(0);
  });

  it("C3-AED-035 two equal blocks decide at the end of block 2: not shockable ends the analysis at t0 + 8.6 s", () => {
    const harness = analysisRig(ASYSTOLE_PATIENT);
    harness.clock.advanceBy(8599);
    expect(aedOf(harness).phase).toBe("analysing");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("noShock");
  });

  it("C3-AED-043 OQ-671 AE14 AE16 a first block that is not shockable and a shockable second block start the charge 0.6 s after block 2", () => {
    const harness = analysisRig(ASYSTOLE_PATIENT);
    const t0 = harness.clock.now();
    harness.clock.advanceBy(4600);
    changePatient(harness, SHOCKABLE);
    harness.clock.advanceBy(4000);
    expect(aedOf(harness)).toMatchObject({ phase: "analysing", charge: "pending" });
    harness.clock.advanceBy(600);
    expect(aedOf(harness).chargeRun?.startedAtMs).toBe(t0 + 9200);
    harness.clock.advanceBy(3400);
    expect(aedOf(harness).phase).toBe("charging");
    harness.clock.advanceBy(1900);
    expect(aedOf(harness).phase).toBe("deliverShock");
  });

  it.each([
    ["coarse VF", SHOCKABLE, "shock"],
    ["asystole", ASYSTOLE_PATIENT, "noShock"],
    ["fine VF", FINE_VF_PATIENT, "noShock"],
    ["sinus rhythm", NON_SHOCKABLE, "noShock"],
  ] as const)(
    "C3-AED-037 C3-AED-084 MD-13 classifies %s with the shared shockable decision: %s",
    (_name, patient, decision) => {
      const harness = analysisRig(patient);
      harness.clock.advanceBy(8600);
      expect(actionsOfType(harness, "analysisDecided").map((action) => action.decision)).toEqual([
        decision,
      ]);
    },
  );

  it("C3-AED-040 OQ-661 chest compressions during the analysis are ignored: the decision comes from the rhythm", () => {
    const harness = analysisRig(SHOCKABLE);
    changePatient(harness, { ...SHOCKABLE, flags: { cprInProgress: true, pulsePresent: false } });
    harness.clock.advanceBy(8600);
    expect(actionsOfType(harness, "analysisDecided").map((action) => action.decision)).toEqual([
      "shock",
    ]);
  });

  it("C3-AED-039 OQ-649 a shockable result is not revised when the rhythm changes after the decision", () => {
    const harness = analysisRig(SHOCKABLE);
    harness.clock.advanceBy(8600);
    changePatient(harness, ASYSTOLE_PATIENT);
    harness.clock.advanceBy(20_000);
    expect(aedOf(harness).phase).toBe("deliverShock");
    expect(actionsOfType(harness, "analysisDecided")).toHaveLength(1);
  });

  it("C3-AED-042 C3-AED-076 OQ-804 the result is logged and sent at the decision time", () => {
    const harness = analysisRig(SHOCKABLE);
    harness.clock.advanceBy(8599);
    expect(logTexts(harness)).toEqual(["Defibrillator activated (AED)", "ECG analysis started"]);
    harness.clock.advanceBy(1);
    expect(logTexts(harness).at(-1)).toBe("ECG analysis result: Shock recommended");
    const negative = analysisRig(ASYSTOLE_PATIENT);
    negative.clock.advanceBy(8600);
    expect(logTexts(negative).at(-1)).toBe("ECG analysis result: Shock not recommended");
  });

  it("C3-AED-077 OQ-666 OQ-670 AE16 after a shockable decision before the charge is complete the instruction stays, the progress bar goes and nothing is spoken", () => {
    const harness = analysisRig(SHOCKABLE);
    harness.clock.advanceBy(8600);
    expect(aedOf(harness).phase).toBe("charging");
    expect(aedInstructionOf(harness)).toBe("doNotTouch");
    expect(displayOf(harness)?.progressSteps).toBeUndefined();
    expect(displayOf(harness)?.chargeFraction).toBeGreaterThan(0);
    expect(startedVoices(harness)).toEqual(["voice-do-not-touch-analysing"]);
  });
});

describe("a new analysis from a charge state", () => {
  const CHARGE_STATES: Readonly<Record<string, () => Harness>> = {
    charging: () => {
      const harness = analysisRig(SHOCKABLE, {
        setup: profileWith({ defib: { chargingToneAed: true } }),
      });
      harness.clock.advanceBy(9000);
      return harness;
    },
    preShock: () => {
      const harness = analysisRig(SHOCKABLE, {
        setup: profileWith({ defib: { preShockCprCompressions: 10, preShockCprMetronome: false } }),
      });
      harness.clock.advanceBy(11_000);
      return harness;
    },
    deliverShock: () => {
      const harness = analysisRig();
      harness.clock.advanceBy(11_500);
      return harness;
    },
  };

  it.each(Object.keys(CHARGE_STATES))(
    "C3-AED-079 AE34 OQ-648 the Analyse key in aed.%s discharges the energy without a message and starts a new analysis; the CPR timer is not reset",
    (state) => {
      const harness = entryOf(CHARGE_STATES, state)();
      const seconds = therapyOf(harness).cpr.seconds;
      const logs = logTexts(harness).length;
      click(harness, "analyse");
      expect(aedOf(harness)).toMatchObject({
        phase: "analysing",
        charge: "none",
        ready: false,
        blocks: [],
      });
      expect(actionsOfType(harness, "analysisStarted")).toHaveLength(2);
      expect(logTexts(harness).slice(logs)).toEqual(["ECG analysis started"]);
      expect(therapyOf(harness).cpr).toEqual({ running: true, seconds });
      expect(actionsOfType(harness, "defibrillate")).toEqual([]);
      harness.clock.advanceBy(60_000);
      expect(actionsOfType(harness, "analysisDecided")).toHaveLength(2);
    },
  );

  it("C3-AED-079 AE34 the tones of the discharged energy stop", () => {
    const harness = entryOf(CHARGE_STATES, "deliverShock")();
    expect(startedTones(harness)).toEqual(["tone-ready"]);
    click(harness, "analyse");
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
    const charging = entryOf(CHARGE_STATES, "charging")();
    click(charging, "analyse");
    expect(stoppedTones(charging)).toEqual(["tone-charging"]);
  });
});

describe("the forced decision of the instructor", () => {
  it("C3-AED-085 AE53 a forced shock charges from block 1 and decides at t0 + 8.6 s on a rhythm that is not shockable", () => {
    const harness = analysisRig(NON_SHOCKABLE);
    send(harness, { type: "server.forceDecision", decision: "shock" });
    harness.clock.advanceBy(4600);
    expect(aedOf(harness).blocks).toEqual([true]);
    harness.clock.advanceBy(4000);
    expect(actionsOfType(harness, "analysisDecided").map((action) => action.decision)).toEqual([
      "shock",
    ]);
    expect(aedOf(harness).phase).toBe("charging");
  });

  it("C3-AED-085 a forced no shock on a shockable rhythm gives Shock not recommended", () => {
    const harness = analysisRig(SHOCKABLE);
    send(harness, { type: "server.forceDecision", decision: "noShock" });
    harness.clock.advanceBy(8600);
    expect(aedOf(harness).phase).toBe("noShock");
  });

  it("C3-AED-085 OQ-806 the device clears its own override when it sends analysisDecided: the next analysis follows the rhythm", () => {
    const harness = analysisRig(SHOCKABLE);
    send(harness, { type: "server.forceDecision", decision: "noShock" });
    expect(snapshotOf(harness).context.decisionOverride).toBe("noShock");
    harness.clock.advanceBy(8600);
    expect(snapshotOf(harness).context.decisionOverride).toBe("auto");
    harness.clock.advanceBy(5000);
    click(harness, "analyse");
    harness.clock.advanceBy(8600);
    expect(actionsOfType(harness, "analysisDecided").map((action) => action.decision)).toEqual([
      "noShock",
      "shock",
    ]);
  });

  it("C3-AED-085 auto clears a stored override and an override given before the analysis applies to it", () => {
    const harness = analysisRig(SHOCKABLE);
    click(harness, "soft7");
    send(harness, { type: "server.forceDecision", decision: "noShock" });
    send(harness, { type: "server.forceDecision", decision: "auto" });
    click(harness, "analyse");
    harness.clock.advanceBy(8600);
    expect(actionsOfType(harness, "analysisDecided").map((action) => action.decision)).toEqual([
      "shock",
    ]);
  });

  it("C3-AED-085 a stopped analysis does not use up the override", () => {
    const harness = analysisRig(SHOCKABLE);
    send(harness, { type: "server.forceDecision", decision: "noShock" });
    click(harness, "soft7");
    expect(snapshotOf(harness).context.decisionOverride).toBe("noShock");
  });
});

describe("the keys during the analysis", () => {
  it("C3-AED-041 AE50 AE51 the Analyse, Shock and AED keys have no effect during the analysis", () => {
    const harness = analysisRig(SHOCKABLE);
    harness.clock.advanceBy(1000);
    const before = aedOf(harness);
    click(harness, "analyse");
    click(harness, "shock");
    click(harness, "aed");
    expect(aedOf(harness)).toBe(before);
    expect(actionsOfType(harness, "analysisStarted")).toHaveLength(1);
  });

  it("C3-AED-041 C3-AED-080 AE39 the jog dial navigates the fields during the analysis", () => {
    const harness = analysisRig(SHOCKABLE);
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    expect(aedOf(harness).phase).toBe("analysing");
  });
});
