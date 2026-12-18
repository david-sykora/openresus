import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { VOICE_LENGTHS_MS } from "../sound/voice-table.js";
import {
  ASYSTOLE_PATIENT,
  SHOCKABLE,
  UNLOCKED_SETUP,
  actionsOfType,
  aedInstructionOf,
  aedLabelsOf,
  aedOf,
  aedRig,
  analysisRig,
  readyRig,
  startedVoices,
} from "./aed-rig.test-support.js";
import { click, effectsOfType, hold, profileWith, snapshotOf } from "./harness.test-support.js";
import { logTexts, startedTones, stoppedTones, therapyOf } from "./manual-rig.test-support.js";
import { therapyDisplayOf } from "./selectors/therapy.js";

import type { VoiceId } from "../sound/voice-files.js";
import type { Harness } from "./harness.test-support.js";

function displayOf(harness: Harness): ReturnType<typeof therapyDisplayOf> {
  return therapyDisplayOf(snapshotOf(harness), harness.clock.now());
}

function raised(harness: Harness, type: string): number {
  return harness.events.filter((event) => event === type).length;
}

/** One start or stop of a voice prompt with the time of the clock. */
interface VoiceStep {
  readonly at: number;
  readonly kind: "play" | "stop";
  readonly id: VoiceId;
}

/** The device after a negative result: Shock not recommended (t0 + 8.6 s). */
function noShockRig(options: Parameters<typeof analysisRig>[1] = {}): Harness {
  const harness = analysisRig(ASYSTOLE_PATIENT, options);
  harness.clock.advanceBy(8600);
  return harness;
}

/** The device in aed.cpr after the shock of a shockable analysis. */
function cprRig(options: Parameters<typeof analysisRig>[1] = {}): Harness {
  const harness = readyRig(SHOCKABLE, options);
  hold(harness, "shock", 200);
  harness.clock.advanceBy(4600);
  return harness;
}

describe("a non-shockable result", () => {
  it("C3-AED-055 AE18 Shock not recommended: no charge, CPR timer reset, the metronome resumes, the Shock key stays locked", () => {
    const harness = analysisRig(ASYSTOLE_PATIENT);
    harness.clock.advanceBy(3000);
    const resumed = raised(harness, "metronome.resume");
    harness.clock.advanceBy(5600);
    expect(aedOf(harness).phase).toBe("noShock");
    expect(aedInstructionOf(harness)).toBe("shockNotRecommended");
    expect(aedOf(harness).charge).toBe("none");
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(raised(harness, "metronome.resume")).toBe(resumed + 1);
    expect(displayOf(harness)?.progressSteps).toBeUndefined();
    hold(harness, "shock", 300);
    expect(actionsOfType(harness, "defibrillate")).toEqual([]);
    expect(aedOf(harness).phase).toBe("noShock");
  });

  it("C3-AED-055 OQ-655 OQ-792 Shock not recommended. is spoken once 0.5 s after the result and Perform CPR. 4.6 s after it", () => {
    const harness = noShockRig();
    harness.clock.advanceBy(499);
    expect(startedVoices(harness)).not.toContain("voice-shock-not-recommended");
    harness.clock.advanceBy(1);
    expect(startedVoices(harness).at(-1)).toBe("voice-shock-not-recommended");
    harness.clock.advanceBy(4099);
    expect(aedOf(harness).phase).toBe("noShock");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("cpr");
    expect(aedInstructionOf(harness)).toBe("performCpr");
    expect(startedVoices(harness).at(-1)).toBe("voice-perform-cpr");
  });

  it("C3-AED-038 C3-AED-055 a charge that had started is discharged and the ready tone never sounds", () => {
    const harness = analysisRig(SHOCKABLE);
    harness.clock.advanceBy(4600);
    expect(aedOf(harness).charge).toBe("pending");
    click(harness, "soft7");
    expect(aedOf(harness).charge).toBe("none");
    expect(startedTones(harness)).toEqual([]);
  });

  it("C3-AED-054 C3-AED-017 the CPR timer restarts at the negative result and the pie shows its radius line", () => {
    const harness = noShockRig();
    expect(displayOf(harness)?.pie).toEqual({ started: true, fraction: 0 });
    harness.clock.advanceBy(30_000);
    expect(displayOf(harness)?.pie?.fraction).toBeCloseTo(0.25, 2);
    expect(displayOf(harness)?.cprS).toBe(30);
  });
});

describe("the CPR phase", () => {
  it("C3-AED-056 AE31 OQ-657 when the CPR timer reaches the interval Press Analyse follows with its voice, the pie stays full and the timer keeps counting", () => {
    const harness = cprRig();
    expect(aedOf(harness).phase).toBe("cpr");
    harness.clock.advanceBy(120_000 - 4600 - 1);
    expect(aedOf(harness).phase).toBe("cpr");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("pressAnalyse");
    expect(aedInstructionOf(harness)).toBe("pressAnalyse");
    expect(displayOf(harness)?.pie).toEqual({ started: true, fraction: 1 });
    const voices = startedVoices(harness).length;
    harness.clock.advanceBy(500);
    expect(startedVoices(harness)).toHaveLength(voices + 1);
    expect(startedVoices(harness).at(-1)).toBe("voice-press-analyse");
    harness.clock.advanceBy(30_000);
    expect(displayOf(harness)).toMatchObject({ cprS: 150, pie: { fraction: 1 } });
    expect(aedOf(harness).phase).toBe("pressAnalyse");
  });

  it("C3-AED-056 C3-SET-104 the interval of the setup ends the CPR phase: 3 min", () => {
    const setup = profileWith({ metronome: { cprIntervalMin: 3 } });
    const harness = cprRig({ setup });
    harness.clock.advanceBy(180_000 - 4600 - 1);
    expect(aedOf(harness).phase).toBe("cpr");
    harness.clock.advanceBy(1);
    expect(aedOf(harness).phase).toBe("pressAnalyse");
  });

  it("C3-AED-017 C3-SET-105 the pie is not drawn with CPR cycle off in the setup", () => {
    const setup = profileWith({ metronome: { cprCycleShown: false } });
    const harness = cprRig({ setup });
    expect(displayOf(harness)?.pie).toBeUndefined();
  });

  it("C3-AED-058 the manual-mode reminder Assess heart rhythm is not shown or spoken in AED mode", () => {
    const harness = cprRig();
    harness.clock.advanceBy(130_000);
    expect(aedInstructionOf(harness)).toBe("pressAnalyse");
    expect(startedVoices(harness)).not.toContain("voice-assess-heart-rhythm");
  });

  const PHASE_RIGS: Readonly<Record<string, () => Harness>> = {
    pressAnalyse: () => aedRig(),
    cpr: () => {
      const harness = analysisRig(SHOCKABLE);
      click(harness, "soft7");
      return harness;
    },
    shockPerformed: () => {
      const harness = readyRig();
      hold(harness, "shock", 200);
      return harness;
    },
    noShock: () => noShockRig(),
    shockAborted: () => {
      const harness = readyRig();
      click(harness, "soft7");
      return harness;
    },
  };

  it.each(Object.keys(PHASE_RIGS))(
    "C3-AED-057 AE11 the Analyse key in aed.%s starts a new analysis",
    (phase) => {
      const harness = entryOf(PHASE_RIGS, phase)();
      expect(aedOf(harness).phase).toBe(phase);
      const started = actionsOfType(harness, "analysisStarted").length;
      click(harness, "analyse");
      expect(aedOf(harness).phase).toBe("analysing");
      expect(actionsOfType(harness, "analysisStarted")).toHaveLength(started + 1);
    },
  );

  it("C3-AED-057 a new analysis ends the note before it: Perform CPR is not spoken", () => {
    const harness = noShockRig();
    harness.clock.advanceBy(100);
    click(harness, "analyse");
    harness.clock.advanceBy(10_000);
    expect(startedVoices(harness)).not.toContain("voice-perform-cpr");
  });
});

describe("Cancel", () => {
  it("C3-AED-078 AE29 OQ-647 Cancel during the analysis stops it without a decision, discharges a running charge, restarts the CPR timer, resumes the metronome and shows Perform CPR without voice", () => {
    const harness = analysisRig(SHOCKABLE, { setup: UNLOCKED_SETUP });
    harness.clock.advanceBy(6000);
    expect(aedOf(harness).charge).toBe("charging");
    const resumed = raised(harness, "metronome.resume");
    const voices = startedVoices(harness).length;
    click(harness, "soft7");
    expect(aedOf(harness)).toMatchObject({ phase: "cpr", charge: "none", t0Ms: undefined });
    expect(aedInstructionOf(harness)).toBe("performCpr");
    expect(aedOf(harness).energySelecting).toBe(true);
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(raised(harness, "metronome.resume")).toBe(resumed + 1);
    expect(actionsOfType(harness, "analysisDecided")).toEqual([]);
    harness.clock.advanceBy(20_000);
    expect(startedVoices(harness)).toHaveLength(voices);
    expect(logTexts(harness)).not.toContain("ECG analysis result: Shock recommended");
  });

  it("C3-AED-078 C3-AED-054 AE30 OQ-673 Cancel in an idle state resets the CPR timer to 00:00 and keeps it running, and starts it if it never ran", () => {
    const harness = aedRig();
    expect(therapyOf(harness).cpr).toEqual({ running: false, seconds: 0 });
    click(harness, "soft7");
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
    expect(aedOf(harness).phase).toBe("pressAnalyse");
    harness.clock.advanceBy(45_000);
    expect(therapyOf(harness).cpr.seconds).toBe(45);
    click(harness, "soft7");
    expect(therapyOf(harness).cpr).toEqual({ running: true, seconds: 0 });
  });

  it("C3-AED-078 AE30 Cancel in aed.cpr, aed.connect and the notes only resets the CPR timer", () => {
    const harness = cprRig();
    harness.clock.advanceBy(10_000);
    click(harness, "soft7");
    expect(aedOf(harness).phase).toBe("cpr");
    expect(therapyOf(harness).cpr.seconds).toBe(0);
  });

  it("C3-AED-068 Cancel stands in every AED state and an empty position five has no effect", () => {
    const harness = aedRig();
    click(harness, "soft5");
    expect(aedOf(harness).phase).toBe("pressAnalyse");
    expect(aedLabelsOf(harness).at(6)).toBe("cancel");
    expect(aedLabelsOf(harness).at(4)).toBe("-");
    click(harness, "analyse");
    expect(aedLabelsOf(harness).at(6)).toBe("cancel");
  });
});

describe("the voice prompts", () => {
  it("C3-SND-011 C3-SND-012 C3-AED-086 OQ-792 the prompts of the sequence start at their offsets and never overlap", () => {
    const harness = aedRig();
    const log: VoiceStep[] = [];
    let seen = 0;
    const watch = (): void => {
      const effects = harness.effects.filter(
        (effect) => effect.type === "playVoice" || effect.type === "stopVoice",
      );
      for (const effect of effects.slice(seen)) {
        log.push({
          at: harness.clock.now(),
          kind: effect.type === "playVoice" ? "play" : "stop",
          id: effect.id,
        });
      }
      seen = effects.length;
    };
    const step = (ms: number): void => {
      for (let elapsed = 0; elapsed < ms; elapsed += 50) {
        harness.clock.advanceBy(50);
        watch();
      }
    };
    watch();
    const start = harness.clock.now();
    step(500);
    click(harness, "analyse");
    const pressed = harness.clock.now();
    step(11_100);
    hold(harness, "shock", 200);
    watch();
    step(5000);
    const plays = log.filter((entry) => entry.kind === "play");
    expect(plays.map((entry) => entry.id)).toEqual([
      "voice-press-analyse",
      "voice-do-not-touch-analysing",
      "voice-deliver-shock",
      "voice-shock-performed",
      "voice-perform-cpr",
    ]);
    expect(plays.at(0)?.at).toBe(start + 500);
    expect(plays.at(1)?.at).toBe(pressed + 900);
    plays.slice(1).forEach((current, index) => {
      const previous = plays.at(index);
      expect(previous).toBeDefined();
      if (previous === undefined) {
        return;
      }
      const ended = previous.at + entryOf(VOICE_LENGTHS_MS, previous.id);
      const stopped = log.some(
        (entry) => entry.kind === "stop" && entry.id === previous.id && entry.at <= current.at,
      );
      expect(ended <= current.at || stopped).toBe(true);
    });
  });

  it("C3-AED-086 OQ-802 a prompt that still waits for its time is dropped when the state it described is left", () => {
    const early = aedRig();
    early.clock.advanceBy(100);
    click(early, "analyse");
    early.clock.advanceBy(1000);
    expect(startedVoices(early)).toEqual(["voice-do-not-touch-analysing"]);
    const cancelled = analysisRig();
    cancelled.clock.advanceBy(400);
    click(cancelled, "soft7");
    cancelled.clock.advanceBy(10_000);
    expect(startedVoices(cancelled)).toEqual([]);
    const shocked = readyRig();
    hold(shocked, "shock", 200);
    shocked.clock.advanceBy(10_000);
    expect(startedVoices(shocked)).not.toContain("voice-deliver-shock");
  });

  it("C3-AED-086 C3-SET-106 without Audio AAM AED the texts and timings stay and no prompt plays", () => {
    const setup = profileWith({ voice: { aedPrompts: false } });
    const harness = analysisRig(SHOCKABLE, { setup });
    harness.clock.advanceBy(10_600);
    expect(aedOf(harness).phase).toBe("deliverShock");
    expect(startedVoices(harness)).toEqual([]);
  });

  it("C3-AED-086 C3-SET-107 Audio AAM Volume Off silences the prompts and a volume of 5 plays them at half the gain", () => {
    const silent = analysisRig(SHOCKABLE, { setup: profileWith({ voice: { volume: "off" } }) });
    silent.clock.advanceBy(10_600);
    expect(startedVoices(silent)).toEqual([]);
    const half = analysisRig(SHOCKABLE, { setup: profileWith({ voice: { volume: 5 } }) });
    half.clock.advanceBy(11_000);
    expect(effectsOfType(half, "playVoice").map((effect) => effect.gain)).toEqual([0.5, 0.5]);
  });

  it("C3-AED-086 C3-SND-012 SN06 leaving AED mode stops a playing prompt and drops the queued ones", () => {
    const harness = aedRig();
    harness.clock.advanceBy(500);
    expect(startedVoices(harness)).toEqual(["voice-press-analyse"]);
    click(harness, "monitor");
    expect(effectsOfType(harness, "stopVoice").map((effect) => effect.id)).toEqual([
      "voice-press-analyse",
    ]);
    const queued = aedRig();
    click(queued, "monitor");
    queued.clock.advanceBy(5000);
    expect(startedVoices(queued)).toEqual([]);
  });

  it("C3-AED-087 C3-SND-013 Cancel and the internal discharge make no sound of their own", () => {
    const harness = readyRig();
    const tones = startedTones(harness).length;
    click(harness, "soft7");
    expect(startedTones(harness)).toHaveLength(tones);
    expect(stoppedTones(harness)).toEqual(["tone-ready"]);
  });
});
