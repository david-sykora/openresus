import { describe, expect, it } from "vitest";

import { chargeTimeMs } from "../therapy/charge-time.js";
import {
  aedRig,
  phaseOf,
  showPatient,
  voicesOf,
  NOT_SHOCKABLE,
  SHOCKABLE,
} from "./aed-rig.test-support.js";
import { actionsOfType, soundLog, statusNow, tapKey } from "./manual-rig.test-support.js";

/** The ids of the voice prompts queued so far, in order. */
function ids(rig: ReturnType<typeof aedRig>): readonly string[] {
  return voicesOf(rig).map((voice) => voice.split(" ")[0] ?? "");
}

describe("MonitorD3 AED: the four common sequences of 06 end to end (factory profile, Adu, shock series 1)", () => {
  it("D3-AED-105 D3-AED-107 D3-AED-050 D3-AED-060 sequence 1, shockable: analysis, shock advised, charging after 2.6 s, charge done, Shock, shock delivered, CPR with the metronome 3.0 s later, then the analysis with 300 J", () => {
    const rig = aedRig();
    rig.advance(6000);
    expect(phaseOf(rig)).toBe("shockAdvised");
    rig.advance(2600);
    expect(phaseOf(rig)).toBe("charging");
    rig.advance(chargeTimeMs(200));
    expect(phaseOf(rig)).toBe("charged");
    tapKey(rig, "shock");
    expect(actionsOfType(rig, "defibrillate")).toMatchObject([{ energyJ: 200, shockNumber: 1 }]);
    rig.advance(1200);
    expect(phaseOf(rig)).toBe("cpr");
    rig.advance(3000);
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ on: true }]);
    const cprStart = rig.clock.now() - 3000;
    rig.advance(cprStart + 120_000 - rig.clock.now());
    expect(phaseOf(rig)).toBe("analyzing");
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ on: true }, { on: false }]);
    expect(statusNow(rig).selectedEnergyJ).toBe(300);
    expect(ids(rig).filter((id) => id !== "voice-apply-pads")).toEqual([
      "voice-analyzing",
      "voice-shock-advised",
      "voice-press-shock",
      "voice-shock-delivered",
      "voice-paused-cpr",
      "voice-analyzing",
    ]);
  });

  it("D3-AED-066 D3-AED-081 sequence 2, non-shockable with the NSA action CPR: analysis, No Shock Advised for 2.0 s, the CPR status with the metronome, then the analysis", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE });
    rig.advance(6000 + 2000 + 3000);
    expect(actionsOfType(rig, "cprMetronome")).toMatchObject([{ on: true }]);
    rig.advance(117_000);
    expect(phaseOf(rig)).toBe("analyzing");
    expect(ids(rig).filter((id) => id !== "voice-apply-pads")).toEqual([
      "voice-analyzing",
      "voice-no-shock",
      "voice-paused-cpr",
      "voice-analyzing",
    ]);
  });

  it("D3-AED-068 D3-AED-069 D3-AED-070 sequence 3, non-shockable with the NSA action monitor: the prompt every 30 s until a shockable rhythm starts a new analysis or Pause for CPR is pressed", () => {
    const rig = aedRig({ patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } });
    rig.advance(6000 + 29_999);
    expect(ids(rig).filter((id) => id === "voice-nsa-monitor")).toHaveLength(1);
    rig.advance(1);
    expect(ids(rig).filter((id) => id === "voice-nsa-monitor")).toHaveLength(2);
    rig.advance(30_000);
    expect(ids(rig).filter((id) => id === "voice-nsa-monitor")).toHaveLength(3);
    showPatient(rig, SHOCKABLE);
    expect(phaseOf(rig)).toBe("analyzing");
    rig.advance(6000);
    expect(phaseOf(rig)).toBe("shockAdvised");
    expect(actionsOfType(rig, "analysisDecided")).toMatchObject([
      { decision: "noShock" },
      { decision: "shock" },
    ]);
  });

  it("D3-AED-045 D3-SET-407 sequence 4, no Shock within 30 s of charge done: the charge-done tone stops, then at once the analysis", () => {
    const rig = aedRig();
    rig.advance(6000 + 2600 + chargeTimeMs(200));
    expect(soundLog(rig).at(-1)).toBe("play tone-charge-done");
    rig.advance(30_000);
    expect(soundLog(rig).slice(-1)).toEqual(["stop tone-charge-done"]);
    expect(phaseOf(rig)).toBe("analyzing");
    expect(ids(rig).at(-1)).toBe("voice-analyzing");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(2);
  });
});
