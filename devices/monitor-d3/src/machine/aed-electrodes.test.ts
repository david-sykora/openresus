import { describe, expect, it } from "vitest";

import {
  NOT_SHOCKABLE,
  SHOCKABLE,
  advanceToChargePhase,
  advanceToCharged,
  aedRig,
  phaseOf,
  showPatient,
  voicesOf,
} from "./aed-rig.test-support.js";
import { actionsOfType, shockLit, soundLog, tapKey, therapyOf } from "./manual-rig.test-support.js";

import type { PatientOverrides } from "../monitoring/patient.test-support.js";
import type { MachineRig } from "./machine-rig.test-support.js";

/** The patient with the pads on or off. */
function withPads(pads: boolean, base: PatientOverrides = SHOCKABLE): PatientOverrides {
  return { ...base, attachments: { pads } };
}

/** The instructor plugs the pads cable in or out. */
function cable(rig: MachineRig, connected: boolean): void {
  rig.send({ type: "server.setTherapyCable", connected, source: "instructor" });
}

describe("MonitorD3 AED electrodes: waiting for the cable and the pads", () => {
  it("D3-AED-020 D3-AED-021 D3-AED-022 the cable is checked first, then the pads: cable off gives connectCable whatever the pads, cable on with pads off gives applyPads", () => {
    const rig = aedRig();
    expect(phaseOf(rig)).toBe("analyzing");
    cable(rig, false);
    expect(phaseOf(rig)).toBe("connectCable");
    showPatient(rig, withPads(false));
    expect(phaseOf(rig)).toBe("connectCable");
    cable(rig, true);
    expect(phaseOf(rig)).toBe("applyPads");
    expect(voicesOf(rig).slice(-2)).toEqual([
      "voice-connect-cable connectCable",
      "voice-apply-pads applyPads",
    ]);
  });

  it("D3-AED-024 AE05 AE06 electrodes that become usable start an analysis at once, with analysisStarted: the cable first (pads on), the pads then (cable on)", () => {
    const rig = aedRig({ simulation: { therapyCable: false } });
    expect(phaseOf(rig)).toBe("connectCable");
    const started = actionsOfType(rig, "analysisStarted").length;
    cable(rig, true);
    expect(phaseOf(rig)).toBe("analyzing");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(started + 1);
    const padsRig = aedRig({ patient: withPads(false) });
    expect(phaseOf(padsRig)).toBe("applyPads");
    showPatient(padsRig, withPads(true));
    expect(phaseOf(padsRig)).toBe("analyzing");
    expect(actionsOfType(padsRig, "analysisStarted")).toHaveLength(1);
  });

  it("D3-AED-024 AE06 a cable plugged in while the pads are off asks for the pads, and the instructor's profile change takes the same route", () => {
    const rig = aedRig({ patient: withPads(false), simulation: { therapyCable: false } });
    expect(phaseOf(rig)).toBe("connectCable");
    rig.send({
      type: "setup.changed",
      profileId: rig.snapshot().context.profileId,
      profile: {
        ...rig.snapshot().context.profile,
        simulation: { ...rig.snapshot().context.profile.simulation, therapyCable: true },
      },
    });
    expect(phaseOf(rig)).toBe("applyPads");
  });

  it("D3-AED-023 the prompts stay until the cause is corrected: nothing else leaves connectCable or applyPads", () => {
    const rig = aedRig({ patient: withPads(false) });
    rig.advance(600_000);
    expect(phaseOf(rig)).toBe("applyPads");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(0);
    expect(therapyOf(rig).charge).toBeUndefined();
  });
});

describe("MonitorD3 AED electrodes lost during the protocol", () => {
  it.each([
    ["pads", "applyPads"],
    ["cable", "connectCable"],
  ] as const)(
    "D3-AED-025 AE09 the %s lost during the analysis stops it without a decision: %s follows, the 6 s timer is gone",
    (lost, phase) => {
      const rig = aedRig();
      rig.advance(3000);
      if (lost === "pads") {
        showPatient(rig, withPads(false));
      } else {
        cable(rig, false);
      }
      expect(phaseOf(rig)).toBe(phase);
      rig.advance(60_000);
      expect(actionsOfType(rig, "analysisDecided")).toEqual([]);
      expect(phaseOf(rig)).toBe(phase);
    },
  );

  it.each(["shockAdvised", "charging", "charged"] as const)(
    "D3-AED-026 AE19 the pads lost in %s remove the charge silently: tones stop, light off, applyPads follows and no shock is possible",
    (phase) => {
      const rig = aedRig();
      advanceToChargePhase(rig, phase);
      expect(phaseOf(rig)).toBe(phase);
      const before = soundLog(rig).length;
      showPatient(rig, withPads(false));
      expect(phaseOf(rig)).toBe("applyPads");
      expect(therapyOf(rig).charge).toBeUndefined();
      expect(shockLit(rig)).toBe(false);
      expect(
        soundLog(rig)
          .slice(before)
          .filter((line) => line.startsWith("stop ")),
      ).toEqual(
        phase === "shockAdvised"
          ? []
          : [phase === "charging" ? "stop tone-charging" : "stop tone-charge-done"],
      );
      tapKey(rig, "shock");
      rig.advance(100_000);
      expect(actionsOfType(rig, "defibrillate")).toHaveLength(0);
      expect(therapyOf(rig).manual).toBeUndefined();
      expect(phaseOf(rig)).toBe("applyPads");
    },
  );

  it("D3-AED-026 the pads cable unplugged by the instructor removes a charge of the AED, as for Manual Defib mode, and nothing in AED mode shows Charge Removed", () => {
    const rig = aedRig();
    advanceToCharged(rig);
    expect(therapyOf(rig).charge?.owner).toBe("aed");
    cable(rig, false);
    expect(phaseOf(rig)).toBe("connectCable");
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(soundLog(rig).at(-1)).toBe("stop tone-charge-done");
    expect(shockLit(rig)).toBe(false);
  });

  it("D3-AED-026 the pads cable unplugged by the profile removes a charge of the AED", () => {
    const rig = aedRig();
    rig.advance(8600 + 100);
    expect(therapyOf(rig).charge?.phase).toBe("charging");
    const { context } = rig.snapshot();
    rig.send({
      type: "setup.changed",
      profileId: context.profileId,
      profile: {
        ...context.profile,
        simulation: { ...context.profile.simulation, therapyCable: false },
      },
    });
    expect(phaseOf(rig)).toBe("connectCable");
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(soundLog(rig).at(-1)).toBe("stop tone-charging");
  });

  it("D3-AED-027 AE09 the pads lost in nsaMonitor stop the monitoring; the electrodes are asked for", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } });
    rig.advance(6000 + 4000);
    expect(phaseOf(rig)).toBe("nsaMonitor");
    cable(rig, false);
    expect(phaseOf(rig)).toBe("connectCable");
    rig.advance(100_000);
    expect(voicesOf(rig).filter((voice) => voice.startsWith("voice-nsa-monitor"))).toHaveLength(1);
  });

  it("D3-AED-028 AE33 the electrodes lost in noShock: the state runs to its end, then the electrodes are asked for instead of the CPR status", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    rig.advance(6000 + 500);
    showPatient(rig, withPads(false, NOT_SHOCKABLE));
    expect(phaseOf(rig)).toBe("noShock");
    rig.advance(1499);
    expect(phaseOf(rig)).toBe("noShock");
    rig.advance(1);
    expect(phaseOf(rig)).toBe("applyPads");
  });

  it("D3-AED-028 AE33 OQ-2458 the electrodes lost in shockDelivered: at its end applyPads follows instead of the analysis (series open) or the CPR status (series done)", () => {
    for (const shockSeries of [2, 1] as const) {
      const rig = aedRig({ aed: { shockSeries } });
      advanceToCharged(rig);
      tapKey(rig, "shock");
      cable(rig, false);
      expect(phaseOf(rig)).toBe("shockDelivered");
      rig.advance(1199);
      expect(phaseOf(rig)).toBe("shockDelivered");
      rig.advance(1);
      expect(phaseOf(rig), `series ${String(shockSeries)}`).toBe("connectCable");
      expect(actionsOfType(rig, "analysisStarted")).toHaveLength(1);
    }
  });

  it("D3-AED-028 AE33 the electrodes lost in impedanceHigh: at its end the electrodes are asked for", () => {
    const rig = aedRig({ simulation: { padImpedanceOhm: 400 } });
    advanceToCharged(rig);
    tapKey(rig, "shock");
    showPatient(rig, withPads(false));
    expect(phaseOf(rig)).toBe("impedanceHigh");
    rig.advance(3000);
    expect(phaseOf(rig)).toBe("applyPads");
  });

  it("D3-AED-028 AE32 the electrodes lost in cpr: the status runs to its end and the metronome runs; then applyPads follows and the metronome stops", () => {
    const rig = aedRig();
    tapKey(rig, "soft1");
    cable(rig, false);
    rig.advance(10_000);
    expect(phaseOf(rig)).toBe("cpr");
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ on: true }]);
    rig.advance(110_000 - 1);
    expect(phaseOf(rig)).toBe("cpr");
    rig.advance(1);
    expect(phaseOf(rig)).toBe("connectCable");
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ on: true }, { on: false }]);
  });

  it("D3-AED-028 the electrodes lost and regained before the end of the state: the state ends as usual", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    rig.advance(6000 + 500);
    cable(rig, false);
    cable(rig, true);
    rig.advance(1500);
    expect(phaseOf(rig)).toBe("cpr");
  });

  it("D3-AED-025 a cable change exactly at the end of the analysis: the decision, due first, is made with the old electrodes and then the loss stops the charge sequence", () => {
    const rig = aedRig();
    rig.advance(5999);
    cable(rig, false);
    expect(phaseOf(rig)).toBe("connectCable");
    const late = aedRig();
    late.advance(6000);
    cable(late, false);
    expect(actionsOfType(late, "analysisDecided")).toMatchObject([{ decision: "shock" }]);
    expect(phaseOf(late)).toBe("connectCable");
    expect(therapyOf(late).charge).toBeUndefined();
  });

  it("D3-AED-028 OQ-2458 a pads change exactly at the end of shockDelivered: the end, due first, starts the analysis and the loss then stops it without a decision", () => {
    const rig = aedRig({ aed: { shockSeries: 2 } });
    advanceToCharged(rig);
    tapKey(rig, "shock");
    rig.advance(1200);
    showPatient(rig, withPads(false));
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(2);
    expect(phaseOf(rig)).toBe("applyPads");
    // Only the decision of the first analysis: the second one never decided.
    expect(actionsOfType(rig, "analysisDecided")).toHaveLength(1);
  });
});
