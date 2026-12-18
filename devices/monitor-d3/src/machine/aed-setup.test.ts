import { describe, expect, it } from "vitest";

import { countdownSecondsOf } from "../aed/aed-model.js";
import {
  advanceToCharged,
  aedOf,
  aedRig,
  phaseOf,
  voicesOf,
  NOT_SHOCKABLE,
  SHOCKABLE,
} from "./aed-rig.test-support.js";
import { actionsOfType, soundLog, tapKey, therapyOf } from "./manual-rig.test-support.js";

describe("MonitorD3 AED setup rows (behaviour part)", () => {
  it("D3-SET-400 aed.shockSeries 3: an analysis follows the shocks 1 and 2, the CPR status the shock 3", () => {
    const rig = aedRig({ aed: { shockSeries: 3 } });
    for (const expected of ["analyzing", "analyzing", "cpr"] as const) {
      rig.advance(6000 + 2600 + 6000);
      tapKey(rig, "shock");
      rig.advance(1200);
      expect(phaseOf(rig)).toBe(expected);
    }
  });

  it.each([30, 60, 90, 120] as const)(
    "D3-SET-407 aed.autoDisarmS %i s: the charge is removed from charge done at its edge, not before",
    (seconds) => {
      const rig = aedRig({ aed: { autoDisarmS: seconds } });
      advanceToCharged(rig);
      rig.advance(seconds * 1000 - 1);
      expect(phaseOf(rig)).toBe("charged");
      rig.advance(1);
      expect(phaseOf(rig)).toBe("analyzing");
      expect(soundLog(rig).at(-1)).toBe("stop tone-charge-done");
    },
  );

  it.each([30, 180] as const)(
    "D3-SET-408 D3-AED-078 aed.cprTimeS %i s: the CPR status ends at its edge, the countdown starts at that time",
    (seconds) => {
      const rig = aedRig({ patient: NOT_SHOCKABLE, aed: { cprTimeS: seconds } });
      tapKey(rig, "soft1");
      const since = aedOf(rig)?.sinceMs ?? 0;
      expect(aedOf(rig)?.endsAtMs).toBe(since + seconds * 1000);
      expect(countdownSecondsOf(seconds * 1000)).toBe(seconds - 1);
      rig.advance(seconds * 1000 - 1);
      expect(phaseOf(rig)).toBe("cpr");
      rig.advance(1);
      expect(phaseOf(rig)).toBe("analyzing");
    },
  );

  it("D3-SET-409 aed.nsaAction decides what follows noShock: cpr gives noShock then the CPR status, monitor gives nsaMonitor", () => {
    const cpr = aedRig({ patient: NOT_SHOCKABLE, aed: { nsaAction: "cpr" } });
    cpr.advance(6000);
    expect(phaseOf(cpr)).toBe("noShock");
    const monitor = aedRig({ patient: NOT_SHOCKABLE, aed: { nsaAction: "monitor" } });
    monitor.advance(6000);
    expect(phaseOf(monitor)).toBe("nsaMonitor");
  });

  it("D3-SET-410 D3-AED-106 with aed.voicePrompts off no voice is queued and the metronome does not run; the texts and timings stay the same", () => {
    const timeline = (voicePrompts: boolean): readonly string[] => {
      const rig = aedRig({ aed: { voicePrompts } });
      const phases: string[] = [];
      for (let step = 0; step < 300; step += 1) {
        rig.advance(200);
        phases.push(phaseOf(rig) ?? "none");
        if (step === 90) {
          tapKey(rig, "shock");
        }
        if (step === 150) {
          tapKey(rig, "soft1");
        }
      }
      if (!voicePrompts) {
        expect(voicesOf(rig)).toEqual([]);
        expect(actionsOfType(rig, "cprMetronome")).toEqual([]);
        expect(rig.log).not.toContain("playMetronome");
      } else {
        expect(voicesOf(rig).length).toBeGreaterThan(3);
      }
      return phases;
    };
    expect(timeline(false)).toEqual(timeline(true));
  });

  it("D3-SET-411 aed.voiceVolume is the voice volume at every switch-on", () => {
    for (const volume of ["low", "med", "high"] as const) {
      const rig = aedRig({ aed: { voiceVolume: volume } });
      expect(rig.snapshot().context.traineeSettings.voiceVolume).toBe(volume);
    }
  });

  it("D3-SET-412 aed.voicePromptIntervalS 60 repeats the connect prompt every 60 s, off plays it once", () => {
    for (const [interval, expected] of [
      [60, 3],
      ["off", 1],
    ] as const) {
      const rig = aedRig({
        simulation: { therapyCable: false },
        aed: { voicePromptIntervalS: interval },
      });
      rig.advance(150_000 - (rig.clock.now() - (aedOf(rig)?.sinceMs ?? 0)));
      expect(voicesOf(rig).filter((voice) => voice.startsWith("voice-connect-cable"))).toHaveLength(
        expected,
      );
    }
  });

  it("D3-SET-413 D3-AED-085 D3-AED-004 aed.initialCprTimeS 30: every AED entry starts with the CPR status whatever the pads and the cable; the first analysis follows its end", () => {
    const rig = aedRig({
      aed: { initialCprTimeS: 30 },
      patient: { ...SHOCKABLE, attachments: { pads: false } },
      simulation: { therapyCable: false },
    });
    expect(phaseOf(rig)).toBe("cpr");
    const since = aedOf(rig)?.sinceMs ?? 0;
    expect(aedOf(rig)?.endsAtMs).toBe(since + 30_000);
    expect(voicesOf(rig)).toEqual(["voice-paused-cpr cpr"]);
    rig.advance(since + 30_000 - 1 - rig.clock.now());
    expect(phaseOf(rig)).toBe("cpr");
    rig.advance(1);
    expect(phaseOf(rig)).toBe("connectCable");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(0);
  });

  it("D3-SET-413 D3-AED-085 with usable electrodes the first analysis follows the initial CPR; later CPR statuses use aed.cprTimeS", () => {
    const rig = aedRig({ aed: { initialCprTimeS: 30 } });
    expect(phaseOf(rig)).toBe("cpr");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(0);
    const since = aedOf(rig)?.sinceMs ?? 0;
    rig.advance(since + 30_000 - rig.clock.now());
    expect(phaseOf(rig)).toBe("analyzing");
    expect(actionsOfType(rig, "analysisStarted")).toHaveLength(1);
    tapKey(rig, "soft1");
    expect(aedOf(rig)?.endsAtMs).toBe(rig.clock.now() + 120_000);
    expect(therapyOf(rig).shocks).toBe(0);
  });

  it("D3-SET-001 D3-SET-413 every entry takes the initial CPR again, also from Monitor mode", () => {
    const rig = aedRig({ aed: { initialCprTimeS: 60 } });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(aedOf(rig)).toMatchObject({ phase: "cpr", endsAtMs: rig.clock.now() + 60_000 });
  });
});
