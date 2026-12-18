import { describe, expect, it } from "vitest";

import { rhythmOf } from "../schedule/fixtures.test-support.js";
import { continuousSignalsOf } from "./continuous-signals.js";
import { fixtureNamed, withPeakToPeak } from "./ecg-fixtures.test-support.js";
import { ECG_LEADS } from "./ecg-lead.js";
import { createRhythmModel } from "./rhythm-model.js";
import { renderRhythm } from "./rhythm-render.js";
import { createSampleGrid } from "./sample-grid.js";
import { projectBuffer } from "./vector-buffer.js";

import type { ScaledSignal } from "./continuous-signals.js";
import type { EcgLead } from "./ecg-lead.js";
import type { VectorBuffer } from "./vector-buffer.js";

const SAMPLES = 400;

/** The real signals of a rhythm, each wrapped so that its evaluations are counted by position. */
function countedSignals(
  signals: readonly ScaledSignal[],
  counts: Map<number, number>,
): readonly ScaledSignal[] {
  return signals.map(({ signal, gain }, position) => ({
    gain,
    signal: {
      vector: signal.vector,
      ...(signal.nearField === undefined ? {} : { nearField: signal.nearField }),
      valueAt: (timeMs: number): number => {
        counts.set(position, (counts.get(position) ?? 0) + 1);
        return signal.valueAt(timeMs);
      },
    },
  }));
}

/** The evaluations per signal and the buffer of a render. */
interface CountedRender {
  readonly evaluations: readonly number[];
  readonly buffer: VectorBuffer;
}

/** Renders a window with counting signals and reads it in the given leads. */
function renderCounted(leads: readonly EcgLead[], rhythmName: string): CountedRender {
  const base = fixtureNamed(rhythmName);
  const rhythm = rhythmName === "vf" ? withPeakToPeak(base, 0.8, 7) : rhythmOf(base, 7);
  const model = createRhythmModel(rhythm);
  const counts = new Map<number, number>();
  const buffer = renderRhythm(
    model,
    createSampleGrid(0, SAMPLES, 250),
    [],
    countedSignals(continuousSignalsOf(model), counts),
  );
  for (const lead of leads) {
    projectBuffer(buffer, lead);
  }
  return {
    buffer,
    evaluations: [...counts.entries()]
      .sort(([first], [second]) => first - second)
      .map(([, count]) => count),
  };
}

/** Evaluations per signal of a render, see {@link renderCounted}. */
function evaluationsFor(leads: readonly EcgLead[], rhythmName: string): readonly number[] {
  return renderCounted(leads, rhythmName).evaluations;
}

describe("CS-05 each component is evaluated once per sample", () => {
  it.each([
    ["vf", 4],
    ["atrial fibrillation", 3],
    ["atrial flutter 2:1", 3],
  ] as const)(
    "CS-05 evaluates every signal of %s (components and wander: %i) once per sample whatever the number of leads",
    (name, signals) => {
      const oneLead = evaluationsFor(["II"], name);
      const twelveLeads = evaluationsFor([...ECG_LEADS], name);

      expect(oneLead).toHaveLength(signals);
      expect(oneLead.every((count) => count === SAMPLES)).toBe(true);
      expect(twelveLeads).toEqual(oneLead);
    },
  );

  it("CS-05 draws the signals the renderer is given, and the rhythm's own when none is given", () => {
    const model = createRhythmModel(withPeakToPeak(fixtureNamed("vf"), 0.8, 7));
    const grid = createSampleGrid(0, 50, 250);

    const own = renderRhythm(model, grid, []);
    const given = renderRhythm(model, grid, [], continuousSignalsOf(model));
    const none = renderRhythm(model, grid, [], []);

    expect(Array.from(given.x)).toEqual(Array.from(own.x));
    expect(Math.max(...none.x.map(Math.abs))).toBe(0);
  });
});

describe("the near-field term reuses the value of its component", () => {
  it("evaluates the fibrillatory components once per sample with 1 lead and with 12 leads although V1 and V2 carry a near-field share", () => {
    const oneLead = renderCounted(["V1"], "atrial fibrillation");
    const twelveLeads = renderCounted([...ECG_LEADS], "atrial fibrillation");

    expect(oneLead.evaluations).toEqual([SAMPLES, SAMPLES, SAMPLES]);
    expect(twelveLeads.evaluations).toEqual(oneLead.evaluations);
    expect([...twelveLeads.buffer.chest.keys()].sort()).toEqual(["V1", "V2"]);
  });

  it("gives the other rhythms no near-field term (ADR 0019: only the AF f-waves)", () => {
    for (const name of ["vf", "atrial flutter 2:1", "sinus"]) {
      expect(renderCounted([...ECG_LEADS], name).buffer.chest.size, name).toBe(0);
    }
  });
});
