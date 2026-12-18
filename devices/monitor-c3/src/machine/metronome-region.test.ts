import { describe, expect, it } from "vitest";

import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { click, hold, inState, press, profileWith, release } from "./harness.test-support.js";
import { chargeToReady, logTexts, selectSync, therapyOf } from "./manual-rig.test-support.js";
import {
  applyMode,
  metronomeOf,
  metronomeRig,
  recordTones,
  sentPatterns,
  timesOf,
} from "./metronome-rig.test-support.js";

import type { MetronomeSelection } from "../metronome/metronome-step.js";
import type { Harness } from "./harness.test-support.js";
import type { TimedTone } from "./metronome-rig.test-support.js";

/** The time between two compression tones at 100/min. */
const PERIOD_MS = 600;

/** A metronome that was started with the menu, with the tones recorded from before the first one. */
interface Scene {
  readonly harness: Harness;
  readonly tones: readonly TimedTone[];
  /** The clock time of the first tone, the origin of the times of the test. */
  readonly origin: number;
  /** The times of the tones with an id since the first tone. */
  readonly timesOf: (id: string) => readonly number[];
}

function scene(
  mode: MetronomeSelection = "adult30to2",
  setup: MonitorC3SetupProfile = profileWith({}),
): Scene {
  const harness = metronomeRig({ setup });
  const tones = recordTones(harness);
  const origin = harness.clock.now();
  applyMode(harness, mode);
  return {
    harness,
    tones,
    origin,
    timesOf: (id) => timesOf(tones, id, origin),
  };
}

describe("the compression tones", () => {
  it("C3-CPR-005 C3-CPR-007 sounds compression 1 when the menu closes and then one tone every 0.6 s at 100/min", () => {
    const { harness, timesOf: times } = scene();
    expect(times("tone-metronome")).toEqual([0]);
    harness.clock.advanceBy(PERIOD_MS - 1);
    expect(times("tone-metronome")).toEqual([0]);
    harness.clock.advanceBy(1);
    harness.clock.advanceBy(PERIOD_MS * 2);
    expect(times("tone-metronome")).toEqual([0, 600, 1200, 1800]);
  });

  it.each([
    ["the lowest adult rate 80/min", { adultCompressionRatePerMin: 80 }, "adult30to2", 750],
    ["the highest adult rate 120/min", { adultCompressionRatePerMin: 120 }, "adult30to2", 500],
    ["the highest child rate 140/min", { childCompressionRatePerMin: 140 }, "child15to2", 429],
    ["the lowest child rate 80/min", { childCompressionRatePerMin: 80 }, "child15to2", 750],
  ] as const)(
    "C3-CPR-007 C3-SET-100 C3-SET-102 spaces the tones by 60 / rate s at %s",
    (_name, metronome, mode, period) => {
      const { harness, timesOf: times } = scene(mode, profileWith({ metronome }));
      harness.clock.advanceBy(period * 3);
      expect(times("tone-metronome")).toEqual([0, period, 2 * period, 3 * period]);
    },
  );

  it("C3-CPR-007 C3-SET-102 uses the child rate for the child modes and the adult rate for the adult modes", () => {
    const setup = profileWith({
      metronome: { adultCompressionRatePerMin: 120, childCompressionRatePerMin: 80 },
    });
    const child = scene("child15to2", setup);
    child.harness.clock.advanceBy(1500);
    expect(child.timesOf("tone-metronome")).toEqual([0, 750, 1500]);
    const adult = scene("adult30to2", setup);
    adult.harness.clock.advanceBy(1000);
    expect(adult.timesOf("tone-metronome")).toEqual([0, 500, 1000]);
  });

  it("C3-CPR-010 C3-SET-108 plays the tones at the gain of the compression volume of the setup", () => {
    const { tones } = scene("adult30to2", profileWith({ metronome: { compressionToneVolume: 4 } }));
    expect(tones.map((tone) => tone.gain)).toEqual([0.4]);
  });

  it("C3-SND-008 plays the first cycle as 25 low tones and 5 high tones, the high ones in the last five places", () => {
    const { harness, tones } = scene();
    harness.clock.advanceBy(PERIOD_MS * 29);
    const ids = tones.map((tone) => tone.id);
    expect(ids).toHaveLength(30);
    expect(ids.slice(0, 25).every((id) => id === "tone-metronome")).toBe(true);
    expect(ids.slice(25)).toEqual(Array<string>(5).fill("tone-metronome-high"));
  });

  it("C3-SND-008 C3-CPR-008 plays 15 tones, the last five high, in a child 15:2 cycle", () => {
    const { harness, tones } = scene("child15to2");
    harness.clock.advanceBy(PERIOD_MS * 14);
    expect(tones.map((tone) => tone.id)).toEqual([
      ...Array<string>(10).fill("tone-metronome"),
      ...Array<string>(5).fill("tone-metronome-high"),
    ]);
  });

  it("C3-CPR-011 C3-SND-008 plays the continuous modes without a high tone and without a ventilation cue, however long they run", () => {
    for (const mode of ["adultContinuous", "childContinuous"] as const) {
      const { harness, tones } = scene(mode);
      harness.clock.advanceBy(PERIOD_MS * 99);
      expect(tones).toHaveLength(100);
      expect(tones.every((tone) => tone.id === "tone-metronome")).toBe(true);
      expect(metronomeOf(harness).phase).toBe("compressions");
    }
  });
});

describe("the ventilation phase", () => {
  it("C3-CPR-008 C3-CPR-009 C3-SND-009 sounds cue 1 one period after the last compression and cue 2 1.8 s later, then compression 1 at the end of the 4 s phase", () => {
    const { harness, timesOf: times } = scene();
    harness.clock.advanceBy(PERIOD_MS * 29);
    expect(times("tone-ventilation")).toEqual([]);
    harness.clock.advanceBy(PERIOD_MS);
    const phaseStart = PERIOD_MS * 30;
    expect(times("tone-ventilation")).toEqual([phaseStart]);
    expect(metronomeOf(harness).phase).toBe("ventilation");
    harness.clock.advanceBy(1799);
    expect(times("tone-ventilation")).toEqual([phaseStart]);
    harness.clock.advanceBy(1);
    expect(times("tone-ventilation")).toEqual([phaseStart, phaseStart + 1800]);
    harness.clock.advanceBy(2199);
    expect(metronomeOf(harness).phase).toBe("ventilation");
    expect(times("tone-metronome")).toHaveLength(25);
    harness.clock.advanceBy(1);
    expect(metronomeOf(harness)).toEqual({
      phase: "compressions",
      mode: "adult30to2",
      compression: 1,
    });
    expect(times("tone-metronome")).toHaveLength(26);
    expect(times("tone-metronome").at(-1)).toBe(phaseStart + 4000);
    harness.clock.advanceBy(PERIOD_MS);
    expect(times("tone-metronome").at(-1)).toBe(phaseStart + 4000 + PERIOD_MS);
  });

  it("C3-SET-101 C3-SET-103 C3-SET-112 takes the phase length from the setup field of the mode: 3 s adult, 8 s child 15:2, 5 s child 30:2", () => {
    const setup = profileWith({
      metronome: {
        adultVentilation30to2S: 3,
        childVentilation15to2S: 8,
        childVentilation30to2S: 5,
      },
    });
    const lengthOf = (mode: "adult30to2" | "child15to2" | "child30to2", cycle: number): number => {
      const { harness, timesOf: times } = scene(mode, setup);
      harness.clock.advanceBy(PERIOD_MS * cycle);
      expect(metronomeOf(harness).phase).toBe("ventilation");
      const phaseStart = PERIOD_MS * cycle;
      harness.clock.advanceBy(10_000);
      return (times("tone-metronome").find((time) => time > phaseStart) ?? 0) - phaseStart;
    };
    expect(lengthOf("adult30to2", 30)).toBe(3000);
    expect(lengthOf("child15to2", 15)).toBe(8000);
    expect(lengthOf("child30to2", 30)).toBe(5000);
  });

  it("C3-SND-023 C3-CPR-009 lets the second cue of a 3 s phase overlap compression 1 of the next cycle: both sound, nothing is stopped", () => {
    const { harness, timesOf: times } = scene(
      "adult30to2",
      profileWith({ metronome: { adultVentilation30to2S: 3 } }),
    );
    const stopped: string[] = [];
    harness.actor.on("stopTone", (effect) => {
      stopped.push(effect.id);
    });
    harness.clock.advanceBy(PERIOD_MS * 30 + 3000);
    expect(times("tone-ventilation")).toEqual([PERIOD_MS * 30, PERIOD_MS * 30 + 1800]);
    expect(times("tone-metronome").at(-1)).toBe(PERIOD_MS * 30 + 3000);
    expect(stopped).toEqual([]);
  });

  it("C3-CPR-009 C3-SET-109 keeps the phase but sounds no cue when the ventilation tone volume is off", () => {
    const { harness, timesOf: times } = scene(
      "adult30to2",
      profileWith({ metronome: { ventilationToneVolume: "off" } }),
    );
    harness.clock.advanceBy(PERIOD_MS * 30);
    expect(metronomeOf(harness).phase).toBe("ventilation");
    harness.clock.advanceBy(4000);
    expect(times("tone-ventilation")).toEqual([]);
    expect(metronomeOf(harness).phase).toBe("compressions");
    expect(times("tone-metronome").at(-1)).toBe(PERIOD_MS * 30 + 4000);
  });

  it("C3-SND-009 plays the cues at the gain of the ventilation tone volume", () => {
    const { harness, tones } = scene(
      "adult30to2",
      profileWith({ metronome: { ventilationToneVolume: 5 } }),
    );
    harness.clock.advanceBy(PERIOD_MS * 30);
    expect(tones.filter((tone) => tone.id === "tone-ventilation").map((tone) => tone.gain)).toEqual(
      [0.5],
    );
  });

  it("C3-CPR-005 stops a ventilation phase at once when Off is applied: no cue, no tone afterwards", () => {
    const { harness, tones } = scene();
    harness.clock.advanceBy(PERIOD_MS * 30 + 100);
    applyMode(harness, "off");
    const count = tones.length;
    harness.clock.advanceBy(20_000);
    expect(tones).toHaveLength(count);
    expect(metronomeOf(harness).phase).toBe("off");
  });
});

describe("the event log and the action", () => {
  it("C3-CPR-019 writes Metronome adult/child <text> at every start and mode change and `off` with the patient of the last mode at the stop", () => {
    const harness = metronomeRig();
    applyMode(harness, "adult30to2");
    applyMode(harness, "childContinuous");
    applyMode(harness, "child15to2");
    applyMode(harness, "off");
    expect(logTexts(harness).filter((text) => text.startsWith("Metronome"))).toEqual([
      "Metronome adult 30:2",
      "Metronome child cont.",
      "Metronome child 15:2",
      "Metronome child off",
    ]);
  });

  it("C3-CPR-020 sends cprMetronome for each mode, and { on: false } at the stop", () => {
    const harness = metronomeRig();
    for (const mode of [
      "adult30to2",
      "child30to2",
      "child15to2",
      "adultContinuous",
      "childContinuous",
      "off",
    ] as const) {
      applyMode(harness, mode);
    }
    expect(sentPatterns(harness)).toEqual([
      { on: true, ratio: "30:2", patient: "adult" },
      { on: true, ratio: "30:2", patient: "child" },
      { on: true, ratio: "15:2", patient: "child" },
      { on: true, continuous: true, patient: "adult" },
      { on: true, continuous: true, patient: "child" },
      { on: false },
    ]);
  });

  it("C3-CPR-020 sends the action at the session time of the change", () => {
    const harness = metronomeRig();
    harness.clock.advanceBy(1234);
    applyMode(harness, "adult30to2");
    const sent = harness.actions.filter((action) => action.type === "cprMetronome");
    expect(sent.map((action) => action.at)).toEqual([harness.clock.now()]);
  });

  it("C3-CPR-020 sends nothing at a pause, a resume or a tone, and nothing when the running mode is applied again", () => {
    const { harness } = scene();
    expect(sentPatterns(harness)).toHaveLength(1);
    harness.clock.advanceBy(PERIOD_MS * 40);
    applyMode(harness, "adult30to2");
    chargeToReady(harness);
    harness.clock.advanceBy(10_000);
    expect(sentPatterns(harness)).toHaveLength(1);
    expect(logTexts(harness).filter((text) => text.startsWith("Metronome"))).toHaveLength(1);
  });
});

describe("the pause at ready", () => {
  /** A metronome that ran for three tones and is paused at ready; the tones are recorded from ready on. */
  function ready(mode: MetronomeSelection = "adult30to2"): Scene {
    const started = scene(mode);
    started.harness.clock.advanceBy(PERIOD_MS * 3);
    chargeToReady(started.harness);
    const origin = started.harness.clock.now();
    const tones = recordTones(started.harness);
    return {
      ...started,
      tones,
      origin,
      timesOf: (id) => timesOf(tones, id, origin),
    };
  }

  it("C3-CPR-015 C3-SND-010 MA13 pauses at ready: no tone sounds, the mode stays, then it resumes with compression 1 of a new cycle 10 s after ready", () => {
    const { harness, timesOf: times } = ready();
    expect(metronomeOf(harness).phase).toBe("paused");
    expect(metronomeOf(harness).mode).toBe("adult30to2");
    harness.clock.advanceBy(9999);
    expect(times("tone-metronome")).toEqual([]);
    harness.clock.advanceBy(1);
    expect(times("tone-metronome")).toEqual([10_000]);
    expect(metronomeOf(harness)).toEqual({
      phase: "compressions",
      mode: "adult30to2",
      compression: 1,
    });
  });

  it("C3-CPR-015 MA20 resumes with compression 1 when the shock is delivered, before the 10 s", () => {
    const { harness, timesOf: times } = ready();
    harness.clock.advanceBy(2000);
    selectSync(harness, "async");
    hold(harness, "shock", 200);
    expect(metronomeOf(harness).phase).toBe("compressions");
    expect(times("tone-metronome")).toEqual([2200]);
    harness.clock.advanceBy(10_000);
    expect(times("tone-metronome").slice(0, 3)).toEqual([2200, 2800, 3400]);
  });

  it("C3-CPR-015 OQ-702 MA14 resumes when the charge is discharged internally before 10 s (Cancel)", () => {
    const { harness, timesOf: times } = ready();
    harness.clock.advanceBy(3000);
    click(harness, "soft7");
    expect(metronomeOf(harness).phase).toBe("compressions");
    expect(times("tone-metronome")).toEqual([3000]);
    harness.clock.advanceBy(10_000);
    expect(times("tone-metronome").length).toBeGreaterThan(10);
  });

  it("C3-CPR-015 MA13 pauses a ventilation phase too: the cue stops and no cue follows, compression 1 comes with the resume", () => {
    const setup = profileWith({ metronome: { childVentilation15to2S: 8 } });
    const { harness } = scene("child15to2", setup);
    harness.clock.advanceBy(PERIOD_MS * 15 + 100);
    expect(metronomeOf(harness).phase).toBe("ventilation");
    const stopped: string[] = [];
    harness.actor.on("stopTone", (effect) => {
      stopped.push(effect.id);
    });
    chargeToReady(harness);
    expect(metronomeOf(harness).phase).toBe("paused");
    expect(stopped).toContain("tone-ventilation");
    const origin = harness.clock.now();
    const tones = recordTones(harness);
    harness.clock.advanceBy(9999);
    expect(tones).toEqual([]);
    harness.clock.advanceBy(1);
    expect(timesOf(tones, "tone-metronome", origin)).toEqual([10_000]);
  });

  it("C3-CPR-015 pauses a metronome that is off without starting it", () => {
    const harness = metronomeRig();
    chargeToReady(harness);
    expect(metronomeOf(harness).phase).toBe("off");
    harness.clock.advanceBy(60_000);
    expect(metronomeOf(harness).phase).toBe("off");
  });

  it("C3-CPR-022 OQ-704 CP22 shows a mode applied during the pause at once and starts its tones when the pause ends", () => {
    const { harness, timesOf: times } = ready();
    expect(therapyOf(harness).phase).toBe("ready");
    applyMode(harness, "child15to2");
    expect(metronomeOf(harness)).toMatchObject({ phase: "paused", mode: "child15to2" });
    expect(sentPatterns(harness).at(-1)).toEqual({ on: true, ratio: "15:2", patient: "child" });
    expect(times("tone-metronome")).toEqual([]);
    harness.clock.advanceBy(10_000);
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", mode: "child15to2" });
    expect(times("tone-metronome")).toEqual([10_000]);
  });

  it("C3-CPR-005 OQ-800 starts a metronome that was off at ready at once, under the ready tone, and the 10 s timer then leaves it running", () => {
    const harness = metronomeRig();
    chargeToReady(harness);
    const origin = harness.clock.now();
    const tones = recordTones(harness);
    applyMode(harness, "adult30to2");
    expect(metronomeOf(harness).phase).toBe("compressions");
    expect(timesOf(tones, "tone-metronome", origin)).toEqual([0]);
    harness.clock.advanceBy(10_000);
    expect(metronomeOf(harness)).toMatchObject({ mode: "adult30to2" });
    expect(timesOf(tones, "tone-metronome", origin).slice(0, 3)).toEqual([0, 600, 1200]);
  });

  it("C3-CPR-022 OQ-800 writes and sends nothing when the paused mode is applied again", () => {
    const { harness } = ready();
    const sent = sentPatterns(harness).length;
    const lines = logTexts(harness).length;
    applyMode(harness, "adult30to2");
    expect(sentPatterns(harness)).toHaveLength(sent);
    expect(logTexts(harness)).toHaveLength(lines);
    expect(metronomeOf(harness).phase).toBe("paused");
  });

  it("C3-CPR-015 OQ-799 resumes the metronome when the Monitor key discharges a held charge silently", () => {
    const { harness, timesOf: times } = ready();
    press(harness, "monitor");
    release(harness, "monitor");
    expect(metronomeOf(harness).phase).toBe("compressions");
    expect(times("tone-metronome")).toEqual([0]);
  });

  it("C3-CPR-015 OQ-799 resumes the paused metronome with compression 1 at once when the AED key leaves manual mode, and the 10 s timer then sends nothing more", () => {
    const { harness, timesOf: times } = ready();
    const sent = sentPatterns(harness).length;
    click(harness, "aed");
    expect(inState(harness, { on: { mode: "aed" } })).toBe(true);
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", compression: 1 });
    expect(times("tone-metronome")).toEqual([0]);
    harness.clock.advanceBy(10_000);
    expect(times("tone-metronome")).toEqual(
      Array.from({ length: 17 }, (_unused, index) => index * PERIOD_MS),
    );
    expect(sentPatterns(harness)).toHaveLength(sent);
  });

  it("C3-CPR-015 OQ-799 keeps a metronome that runs while the charge is still charging running, without a new cycle, when the Monitor key leaves manual mode", () => {
    const { harness } = scene();
    harness.clock.advanceBy(PERIOD_MS * 2);
    click(harness, "charge");
    expect(therapyOf(harness).phase).toBe("charging");
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", compression: 3 });
    press(harness, "monitor");
    release(harness, "monitor");
    expect(metronomeOf(harness)).toMatchObject({ phase: "compressions", compression: 3 });
  });
});
