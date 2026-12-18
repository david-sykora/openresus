import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import { profileWith } from "../machine/harness.test-support.js";
import { freshMetronome } from "./metronome-model.js";
import { stepMetronome } from "./metronome-step.js";

import type { MetronomeInput, MetronomeStep } from "./metronome-effects.js";
import type { MetronomeMode, MetronomeState } from "./metronome-model.js";
import type { MetronomeEvent } from "./metronome-step.js";

const FACTORY: MetronomeInput = { setup: monitorC3FactoryProfile };

function running(mode: MetronomeMode, compression = 1): MetronomeState {
  return { phase: "compressions", mode, compression };
}

function stepOf(state: MetronomeState, event: MetronomeEvent, input = FACTORY): MetronomeStep {
  return stepMetronome(state, event, input);
}

function select(state: MetronomeState, mode: MetronomeMode | "off"): MetronomeStep {
  return stepOf(state, { kind: "select", selection: mode });
}

const TOCK: MetronomeEvent = { kind: "timer", name: "tock" };

describe("applying a mode", () => {
  it("C3-CPR-005 CP13 starts a metronome that is off with compression 1 at once, the next tone after 0.6 s, the line, the log and the action", () => {
    const step = select(freshMetronome(), "adult30to2");
    expect(step.state).toEqual({ phase: "compressions", mode: "adult30to2", compression: 1 });
    expect(step.effects).toEqual([
      { kind: "tone", id: "tone-metronome", on: true },
      { kind: "timer", name: "tock", delayMs: 600 },
      { kind: "log", text: "Metronome adult 30:2" },
      { kind: "send", mode: "adult30to2" },
    ]);
  });

  it("C3-CPR-005 CP13 changes the mode of a running metronome with a new cycle", () => {
    const step = select(running("adult30to2", 17), "child15to2");
    expect(step.state).toEqual({ phase: "compressions", mode: "child15to2", compression: 1 });
    expect(step.effects).toContainEqual({ kind: "log", text: "Metronome child 15:2" });
    expect(step.effects).toContainEqual({ kind: "send", mode: "child15to2" });
    expect(step.effects).toContainEqual({ kind: "tone", id: "tone-metronome", on: true });
  });

  it("C3-CPR-005 CP13 ends a ventilation phase when another mode is applied: its timers and its cue stop", () => {
    const step = select(
      { phase: "ventilation", mode: "adult30to2", compression: 30 },
      "adultContinuous",
    );
    expect(step.effects).toContainEqual({ kind: "timer", name: "ventilation", delayMs: undefined });
    expect(step.effects).toContainEqual({ kind: "timer", name: "ventCue", delayMs: undefined });
    expect(step.effects).toContainEqual({ kind: "tone", id: "tone-ventilation", on: false });
    expect(step.state.phase).toBe("compressions");
  });

  it("C3-CPR-005 changes nothing when the running mode is applied again", () => {
    const state = running("child30to2", 7);
    expect(select(state, "child30to2")).toEqual({ state, effects: [] });
  });

  it("C3-CPR-005 CP14 stops the metronome with Off: timers, log with the patient of the mode, the action", () => {
    const step = select(running("child15to2", 4), "off");
    expect(step.state).toEqual(freshMetronome());
    expect(step.effects).toEqual([
      { kind: "timer", name: "tock", delayMs: undefined },
      { kind: "timer", name: "ventilation", delayMs: undefined },
      { kind: "timer", name: "ventCue", delayMs: undefined },
      { kind: "log", text: "Metronome child off" },
      { kind: "send", mode: undefined },
    ]);
  });

  it("C3-CPR-005 CP14 stops a ventilation cue that still sounds when Off is applied", () => {
    const step = select({ phase: "ventilation", mode: "adult30to2", compression: 30 }, "off");
    expect(step.effects).toContainEqual({ kind: "tone", id: "tone-ventilation", on: false });
  });

  it("C3-CPR-005 does nothing when Off is applied to a metronome that is off", () => {
    expect(select(freshMetronome(), "off")).toEqual({ state: freshMetronome(), effects: [] });
  });
});

describe("the compression tones", () => {
  it("C3-CPR-008 CP15 counts the compressions and makes the last five of a 30:2 cycle high", () => {
    let state = running("adult30to2");
    const tones: string[] = [];
    for (let tock = 1; tock < 30; tock += 1) {
      const step = stepOf(state, TOCK);
      state = step.state;
      tones.push(
        step.effects.flatMap((effect) => (effect.kind === "tone" ? [effect.id] : []))[0] ?? "",
      );
    }
    expect(state).toEqual({ phase: "compressions", mode: "adult30to2", compression: 30 });
    expect(tones.slice(0, 24).every((id) => id === "tone-metronome")).toBe(true);
    expect(tones.slice(24)).toEqual(Array<string>(5).fill("tone-metronome-high"));
    expect(tones).toHaveLength(29);
  });

  it("C3-CPR-008 CP15 makes compressions 11 to 15 of a 15:2 cycle high", () => {
    const tone = (compression: number): string | undefined =>
      stepOf(running("child15to2", compression - 1), TOCK).effects.flatMap((effect) =>
        effect.kind === "tone" ? [effect.id] : [],
      )[0];
    expect(tone(10)).toBe("tone-metronome");
    expect(tone(11)).toBe("tone-metronome-high");
    expect(tone(15)).toBe("tone-metronome-high");
  });

  it("C3-CPR-011 CP15 keeps the continuous modes at the low tone without a ventilation phase", () => {
    for (const mode of ["adultContinuous", "childContinuous"] as const) {
      const step = stepOf(running(mode, 1), TOCK);
      expect(step.state.phase).toBe("compressions");
      expect(step.effects).toContainEqual({ kind: "tone", id: "tone-metronome", on: true });
      expect(
        step.effects.some((effect) => effect.kind === "tone" && effect.id === "tone-ventilation"),
      ).toBe(false);
    }
  });

  it("C3-CPR-007 CP15 starts the next tock after 60 / rate s of the mode's own rate", () => {
    const setup = profileWith({
      metronome: { adultCompressionRatePerMin: 120, childCompressionRatePerMin: 80 },
    });
    const adult = stepOf(running("adult30to2"), TOCK, { setup });
    const child = stepOf(running("child30to2"), TOCK, { setup });
    expect(adult.effects).toContainEqual({ kind: "timer", name: "tock", delayMs: 500 });
    expect(child.effects).toContainEqual({ kind: "timer", name: "tock", delayMs: 750 });
  });
});

describe("the ventilation phase", () => {
  it("C3-CPR-008 C3-CPR-009 CP16 starts the phase after the last compression: cue 1 at once, cue 2 after 1.8 s, the phase length from the setup", () => {
    const step = stepOf(running("adult30to2", 30), TOCK);
    expect(step.state).toEqual({ phase: "ventilation", mode: "adult30to2", compression: 30 });
    expect(step.effects).toEqual([
      { kind: "tone", id: "tone-ventilation", on: true },
      { kind: "timer", name: "ventCue", delayMs: 1800 },
      { kind: "timer", name: "ventilation", delayMs: 4000 },
    ]);
  });

  it("C3-CPR-008 CP16 starts it after compression 15 of a child 15:2 cycle", () => {
    const step = stepOf(running("child15to2", 15), TOCK);
    expect(step.state.phase).toBe("ventilation");
  });

  it("C3-CPR-009 CP25 sounds the second cue when the cue timer fires", () => {
    const state: MetronomeState = { phase: "ventilation", mode: "adult30to2", compression: 30 };
    expect(stepOf(state, { kind: "timer", name: "ventCue" })).toEqual({
      state,
      effects: [{ kind: "tone", id: "tone-ventilation", on: true }],
    });
  });

  it("C3-CPR-008 C3-SND-023 CP17 starts compression 1 of the next cycle at the end of the phase without stopping the second cue", () => {
    const state: MetronomeState = { phase: "ventilation", mode: "child30to2", compression: 30 };
    const step = stepOf(state, { kind: "timer", name: "ventilation" });
    expect(step.state).toEqual({ phase: "compressions", mode: "child30to2", compression: 1 });
    expect(step.effects).toEqual([
      { kind: "tone", id: "tone-metronome", on: true },
      { kind: "timer", name: "tock", delayMs: 600 },
    ]);
  });

  it("C3-CPR-009 ignores a cue or a phase end that arrives outside the ventilation phase", () => {
    const state = running("adult30to2", 3);
    expect(stepOf(state, { kind: "timer", name: "ventCue" }).effects).toEqual([]);
    expect(stepOf(state, { kind: "timer", name: "ventilation" }).effects).toEqual([]);
    const off = freshMetronome();
    expect(stepOf(off, TOCK)).toEqual({ state: off, effects: [] });
  });
});

describe("pause and resume", () => {
  it("C3-CPR-015 CP18 pauses the compressions: the timers stop, the mode stays, nothing is sent or written", () => {
    const step = stepOf(running("adult30to2", 12), { kind: "pause" });
    expect(step.state).toEqual({ phase: "paused", mode: "adult30to2", compression: 12 });
    expect(step.effects).toEqual([
      { kind: "timer", name: "tock", delayMs: undefined },
      { kind: "timer", name: "ventilation", delayMs: undefined },
      { kind: "timer", name: "ventCue", delayMs: undefined },
    ]);
  });

  it("C3-CPR-015 CP18 stops the ventilation cue that still sounds when the phase is paused", () => {
    const step = stepOf(
      { phase: "ventilation", mode: "child30to2", compression: 30 },
      { kind: "pause" },
    );
    expect(step.state.phase).toBe("paused");
    expect(step.effects).toContainEqual({ kind: "tone", id: "tone-ventilation", on: false });
  });

  it("C3-CPR-015 CP18 does not pause a metronome that is off or already paused", () => {
    const off = freshMetronome();
    expect(stepOf(off, { kind: "pause" })).toEqual({ state: off, effects: [] });
    const paused: MetronomeState = { phase: "paused", mode: "adult30to2", compression: 3 };
    expect(stepOf(paused, { kind: "pause" })).toEqual({ state: paused, effects: [] });
  });

  it("C3-CPR-015 CP19 resumes with compression 1 of a new cycle at once, sending and writing nothing", () => {
    const paused: MetronomeState = { phase: "paused", mode: "adult30to2", compression: 17 };
    const step = stepOf(paused, { kind: "resume" });
    expect(step.state).toEqual({ phase: "compressions", mode: "adult30to2", compression: 1 });
    expect(step.effects).toEqual([
      { kind: "tone", id: "tone-metronome", on: true },
      { kind: "timer", name: "tock", delayMs: 600 },
    ]);
  });

  it("C3-CPR-015 CP19 ignores a resume of a metronome that runs or is off", () => {
    const state = running("child15to2", 9);
    expect(stepOf(state, { kind: "resume" })).toEqual({ state, effects: [] });
    expect(stepOf(freshMetronome(), { kind: "resume" }).effects).toEqual([]);
  });

  it("C3-CPR-022 OQ-704 CP22 shows the mode applied during the pause at once and starts its tones at the resume", () => {
    const paused: MetronomeState = { phase: "paused", mode: "adult30to2", compression: 4 };
    const applied = select(paused, "child30to2");
    expect(applied.state).toEqual({ phase: "paused", mode: "child30to2", compression: 4 });
    expect(applied.effects).toEqual([
      { kind: "log", text: "Metronome child 30:2" },
      { kind: "send", mode: "child30to2" },
    ]);
    const resumed = stepOf(applied.state, { kind: "resume" });
    expect(resumed.state.mode).toBe("child30to2");
    expect(resumed.effects).toContainEqual({ kind: "timer", name: "tock", delayMs: 600 });
  });

  it("C3-CPR-022 CP22 changes nothing when the mode of the pause is applied again", () => {
    const paused: MetronomeState = { phase: "paused", mode: "adult30to2", compression: 4 };
    expect(select(paused, "adult30to2")).toEqual({ state: paused, effects: [] });
  });

  it("C3-CPR-005 CP14 stops a paused metronome with Off", () => {
    const paused: MetronomeState = { phase: "paused", mode: "adult30to2", compression: 4 };
    const step = select(paused, "off");
    expect(step.state).toEqual(freshMetronome());
    expect(step.effects).toContainEqual({ kind: "send", mode: undefined });
  });
});

describe("stop", () => {
  it("C3-CPR-017 CP20 stops from every state it is on in, once", () => {
    const states: readonly MetronomeState[] = [
      running("adult30to2"),
      { phase: "ventilation", mode: "adult30to2", compression: 30 },
      { phase: "paused", mode: "adult30to2", compression: 5 },
    ];
    for (const state of states) {
      const step = stepOf(state, { kind: "stop" });
      expect(step.state).toEqual(freshMetronome());
      expect(step.effects.filter((effect) => effect.kind === "send")).toEqual([
        { kind: "send", mode: undefined },
      ]);
      expect(step.effects).toContainEqual({ kind: "log", text: "Metronome adult off" });
      expect(stepOf(step.state, { kind: "stop" })).toEqual({ state: step.state, effects: [] });
    }
  });
});

describe("autostart", () => {
  it("C3-CPR-018 CP21 starts the mode of the setup at the entry of manual mode", () => {
    const setup = profileWith({ metronome: { autostartManual: "child15to2" } });
    const step = stepOf(freshMetronome(), { kind: "manualEntered" }, { setup });
    expect(step.state).toEqual({ phase: "compressions", mode: "child15to2", compression: 1 });
    expect(step.effects).toContainEqual({ kind: "send", mode: "child15to2" });
    expect(step.effects).toContainEqual({ kind: "log", text: "Metronome child 15:2" });
  });

  it("C3-CPR-018 CP21 does nothing when the autostart is off", () => {
    expect(stepOf(freshMetronome(), { kind: "manualEntered" })).toEqual({
      state: freshMetronome(),
      effects: [],
    });
  });

  it("C3-CPR-018 OQ-703 CP21 leaves a metronome that runs or waits unchanged", () => {
    const setup = profileWith({ metronome: { autostartManual: "adult30to2" } });
    const states: readonly MetronomeState[] = [
      running("child30to2", 5),
      { phase: "paused", mode: "child30to2", compression: 5 },
    ];
    for (const state of states) {
      expect(stepOf(state, { kind: "manualEntered" }, { setup })).toEqual({ state, effects: [] });
    }
  });
});

describe("the volume", () => {
  it("C3-CPR-006 C3-SND-015 CP24 sets the compression and the ventilation tone volume", () => {
    const step = stepOf(freshMetronome(), { kind: "volume", n: 7 });
    expect(step.state).toEqual(freshMetronome());
    expect(step.effects).toEqual([
      { kind: "volume", source: "compression", volume: 7 },
      { kind: "volume", source: "ventilation", volume: 7 },
    ]);
  });

  it("C3-CPR-006 C3-SET-109 CP24 leaves the ventilation tone off when the setup has it off", () => {
    const setup = profileWith({ metronome: { ventilationToneVolume: "off" } });
    const step = stepOf(freshMetronome(), { kind: "volume", n: 3 }, { setup });
    expect(step.effects).toEqual([{ kind: "volume", source: "compression", volume: 3 }]);
  });
});
