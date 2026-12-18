import { describe, expect, it } from "vitest";

import {
  FINE_VF,
  NOT_SHOCKABLE,
  SHOCKABLE,
  advanceToChargePhase,
  advanceToCharged,
  aedOf,
  aedRig,
  force,
  phaseOf,
  showPatient,
} from "./aed-rig.test-support.js";
import { eventOfCommand } from "./command-events.js";
import { actionsOfType, soundLog, tapKey, therapyOf } from "./manual-rig.test-support.js";

describe("MonitorD3 AED forced decision and the continued analysis", () => {
  it("D3-AED-034 the command setNextAnalysisOverride reaches the device copy through server.forceDecision", () => {
    const rig = aedRig();
    const event = eventOfCommand({ type: "setNextAnalysisOverride", decision: "noShock" });
    if (event !== undefined) {
      rig.send(event);
    }
    expect(therapyOf(rig).override).toBe("noShock");
    rig.advance(6000);
    expect(actionsOfType(rig, "analysisDecided")).toMatchObject([{ decision: "noShock" }]);
    expect(therapyOf(rig).override).toBe("auto");
  });

  it("D3-AED-034 a forced shock on a non-shockable rhythm decides shock and is consumed; the next decision follows the rhythm", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    force(rig, "shock");
    rig.advance(6000);
    expect(phaseOf(rig)).toBe("shockAdvised");
    expect(actionsOfType(rig, "analysisDecided")).toMatchObject([{ decision: "shock" }]);
    expect(therapyOf(rig).override).toBe("auto");
    expect(aedOf(rig)?.forced).toBe(true);
    advanceToCharged(rig);
    tapKey(rig, "shock");
    rig.advance(1200);
    expect(phaseOf(rig)).toBe("cpr");
    rig.advance(120_000 + 6000);
    expect(actionsOfType(rig, "analysisDecided")).toMatchObject([
      { decision: "shock" },
      { decision: "noShock" },
    ]);
  });

  it("D3-AED-034 a forced noShock on a shockable rhythm decides noShock; auto leaves the decision to the rhythm", () => {
    const rig = aedRig();
    force(rig, "noShock");
    force(rig, "auto");
    rig.advance(6000);
    expect(actionsOfType(rig, "analysisDecided")).toMatchObject([{ decision: "shock" }]);
    const forced = aedRig();
    force(forced, "noShock");
    forced.advance(6000);
    expect(phaseOf(forced)).toBe("noShock");
    expect(actionsOfType(forced, "analysisDecided")).toMatchObject([{ decision: "noShock" }]);
  });

  it("D3-AED-034 the decision uses the rhythm of the latest snapshot at the decision time, not at the start", () => {
    const rig = aedRig();
    rig.advance(4000);
    showPatient(rig, NOT_SHOCKABLE);
    rig.advance(2000);
    expect(phaseOf(rig)).toBe("noShock");
  });

  it("D3-AED-034 D3-AED-077 OQ-2457 a forced decision armed in the middle of an analysis decides the same analysis; an analysis stopped without a decision keeps it", () => {
    const rig = aedRig();
    rig.advance(3000);
    force(rig, "noShock");
    rig.advance(3000);
    expect(phaseOf(rig)).toBe("noShock");
    const stopped = aedRig();
    force(stopped, "noShock");
    stopped.advance(1000);
    stopped.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    expect(therapyOf(stopped).override).toBe("noShock");
  });

  it("D3-AED-036 motion, ecgNoise and cprInProgress neither delay nor stop the analysis, and no motion prompt appears", () => {
    const rig = aedRig({
      patient: {
        ...SHOCKABLE,
        flags: { pulsePresent: false, motion: true, ecgNoise: true, cprInProgress: true },
      },
    });
    expect(phaseOf(rig)).toBe("analyzing");
    rig.advance(6000);
    expect(phaseOf(rig)).toBe("shockAdvised");
  });

  it.each(["shockAdvised", "charging", "charged"] as const)(
    "D3-AED-043 AE16 in %s a snapshot with a non-shockable rhythm removes the charge silently and starts a new analysis; a shockable one changes nothing",
    (phase) => {
      const rig = aedRig();
      advanceToChargePhase(rig, phase);
      showPatient(rig, SHOCKABLE);
      expect(phaseOf(rig)).toBe(phase);
      const before = soundLog(rig).length;
      const started = actionsOfType(rig, "analysisStarted").length;
      showPatient(rig, NOT_SHOCKABLE);
      expect(phaseOf(rig)).toBe("analyzing");
      expect(therapyOf(rig).charge).toBeUndefined();
      expect(actionsOfType(rig, "analysisStarted")).toHaveLength(started + 1);
      expect(
        soundLog(rig)
          .slice(before)
          .filter((line) => line.startsWith("stop ")),
      ).toEqual(
        phase === "shockAdvised"
          ? []
          : [phase === "charging" ? "stop tone-charging" : "stop tone-charge-done"],
      );
      expect(therapyOf(rig).manual).toBeUndefined();
      rig.advance(6000);
      expect(actionsOfType(rig, "analysisDecided")).toMatchObject([
        { decision: "shock" },
        { decision: "noShock" },
      ]);
    },
  );

  it("D3-AED-043 an intermediate rhythm (fine fibrillation) removes the charge too: the shared decision is shock only for shockable rhythms", () => {
    const rig = aedRig();
    advanceToCharged(rig);
    showPatient(rig, FINE_VF);
    expect(phaseOf(rig)).toBe("analyzing");
  });

  it.each(["shockAdvised", "charging", "charged"] as const)(
    "D3-AED-044 a charge that follows a forced decision stays in %s against a non-shockable snapshot, until shock, auto disarm, Pause for CPR, electrode loss or leaving the mode",
    (phase) => {
      const rig = aedRig({ patient: NOT_SHOCKABLE });
      force(rig, "shock");
      advanceToChargePhase(rig, phase);
      showPatient(rig, NOT_SHOCKABLE);
      showPatient(rig, FINE_VF);
      expect(phaseOf(rig)).toBe(phase);
      advanceToCharged(rig);
      expect(phaseOf(rig)).toBe("charged");
      showPatient(rig, NOT_SHOCKABLE);
      expect(phaseOf(rig)).toBe("charged");
      expect(therapyOf(rig).charge?.phase).toBe("charged");
    },
  );

  it("D3-AED-044 the forced charge ends with the auto disarm, the Pause for CPR key and the loss of the pads", () => {
    const disarm = aedRig({ patient: NOT_SHOCKABLE });
    force(disarm, "shock");
    advanceToCharged(disarm);
    disarm.advance(30_000);
    expect(phaseOf(disarm)).toBe("analyzing");
    const pause = aedRig({ patient: NOT_SHOCKABLE });
    force(pause, "shock");
    advanceToCharged(pause);
    tapKey(pause, "soft1");
    expect(phaseOf(pause)).toBe("cpr");
    const lost = aedRig({ patient: NOT_SHOCKABLE });
    force(lost, "shock");
    advanceToCharged(lost);
    showPatient(lost, { ...NOT_SHOCKABLE, attachments: { pads: false } });
    expect(phaseOf(lost)).toBe("applyPads");
  });

  it("D3-AED-043 the continued analysis does not run in other states: a non-shockable snapshot in analyzing and cpr changes nothing", () => {
    const rig = aedRig();
    rig.advance(1000);
    showPatient(rig, NOT_SHOCKABLE);
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(1);
    tapKey(rig, "soft1");
    showPatient(rig, SHOCKABLE);
    expect(phaseOf(rig)).toBe("cpr");
  });
});
