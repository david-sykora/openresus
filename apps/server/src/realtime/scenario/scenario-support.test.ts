import { describe, expect, it } from "vitest";

import {
  EventLogEntrySchema,
  ChecklistIdSchema,
  PhaseIdSchema,
  RhythmIdSchema,
  ScenarioIdSchema,
  SessionTimeMsSchema,
} from "@openresus/protocol";
import type { ScenarioProgress, ScenarioRefusalReason } from "@openresus/protocol";
import {
  compileChecklist,
  findBuiltinScenario,
  initialState,
  progress,
} from "@openresus/scenario-engine";
import type { ScenarioEffect } from "@openresus/scenario-engine";

import { progressKey } from "./progress-key.js";
import {
  effectLogEntry,
  engineLogEntry,
  scenarioSelectedLogEntry,
} from "./scenario-log-entries.js";
import { refusalAck } from "./scenario-refusal.js";
import { phaseTitleOf, titleOfEntry } from "./scenario-titles.js";

const AT = SessionTimeMsSchema.parse(1234);

function alsProgress(simulationMs: number): ScenarioProgress {
  const definition = findBuiltinScenario("als-adult");
  if (definition === undefined) {
    throw new Error("no als-adult");
  }
  return progress(
    definition,
    compileChecklist(definition),
    { ...initialState(definition), status: "running", startedAtMs: 0 },
    [],
    simulationMs,
    "cs",
  );
}

describe("progressKey", () => {
  it("is the same for two views that differ only in what moves with the clock", () => {
    expect(progressKey(alsProgress(1000))).toBe(progressKey(alsProgress(90_000)));
    expect(alsProgress(1000).scenarioMs).not.toBe(alsProgress(90_000).scenarioMs);
  });

  it("differs when the state of the scenario differs", () => {
    const view = alsProgress(1000);

    expect(progressKey({ ...view, mode: "ask" })).not.toBe(progressKey(view));
    expect(progressKey({ ...view, overridden: true })).not.toBe(progressKey(view));
    expect(
      progressKey({
        ...view,
        pending: { transitionIndex: 0, toTitle: "x", reason: "y", remainingMs: 5000 },
      }),
    ).not.toBe(progressKey(view));
  });

  it("does not depend on the remaining hold of a pending transition", () => {
    const view = alsProgress(1000);
    const pending = { transitionIndex: 0, toTitle: "x", reason: "y" };

    expect(progressKey({ ...view, pending: { ...pending, remainingMs: 5000 } })).toBe(
      progressKey({ ...view, pending: { ...pending, remainingMs: 100 } }),
    );
  });
});

describe("refusalAck", () => {
  const CASES: readonly (readonly [ScenarioRefusalReason, "conflict" | "notFound"])[] = [
    ["noScenario", "conflict"],
    ["wrongPhase", "conflict"],
    ["notPending", "conflict"],
    ["scenarioEnded", "conflict"],
    ["unknownTransition", "notFound"],
    ["unknownPhase", "notFound"],
  ];

  it.each(CASES)("answers %s with the code %s and the reason as the message", (reason, error) => {
    expect(refusalAck(reason)).toEqual({ ok: false, error, message: reason });
  });
});

describe("the entries of the scenario", () => {
  it("adds the title of the phase to a phase entry, a proposal and a dismissal, and to no other entry", () => {
    const phaseEntered = engineLogEntry(
      AT,
      {
        type: "scenarioPhaseEntered",
        payload: {
          fromPhaseId: null,
          toPhaseId: PhaseIdSchema.parse("vf-first-cycle"),
          cause: "start",
          scenarioMs: 0,
        },
      },
      { toTitle: { en: "VF – cycle 1", cs: "VF – 1. cyklus" } },
    );
    const ended = engineLogEntry(
      AT,
      { type: "scenarioEnded", payload: { cause: "stopped", scenarioMs: 5 } },
      { toTitle: { en: "ignored" } },
    );

    expect(phaseEntered).toMatchObject({
      source: "server",
      sessionTimeMs: 1234,
      payload: { toTitle: { en: "VF – cycle 1", cs: "VF – 1. cyklus" } },
    });
    expect(ended.payload).toEqual({ cause: "stopped", scenarioMs: 5 });
  });

  it("gives the entry of the selection the title of the scenario", () => {
    const entry = scenarioSelectedLogEntry(AT, {
      scenarioId: ScenarioIdSchema.parse("als-adult"),
      checklistId: ChecklistIdSchema.parse("scenario:als-adult:v2"),
      title: { en: "ALS adult", cs: "ALS dospělý" },
    });

    expect(entry).toMatchObject({
      type: "scenarioSelected",
      source: "server",
      payload: { title: { en: "ALS adult", cs: "ALS dospělý" }, scenarioMs: 0 },
    });
  });

  it("logs the patient commands of a phase with the source server; setHemodynamics as hemodynamicsChanged", () => {
    const effects: readonly ScenarioEffect[] = [
      { type: "setRhythm", rhythmId: RhythmIdSchema.parse("sinus"), rateBpm: 100 },
      { type: "setHemodynamics", value: "unstable", transitionMs: 0 },
      { type: "setVitals", vitals: { spo2: 92 }, transitionMs: 0 },
      { type: "setPacingResponse", pacedVitals: { systolic: 104, diastolic: 62, spo2: 95 } },
    ];

    expect(effects.map((effect) => effectLogEntry(AT, effect))).toMatchObject([
      { type: "setRhythm", source: "server", payload: { rhythmId: "sinus", rateBpm: 100 } },
      { type: "hemodynamicsChanged", source: "server", payload: { value: "unstable" } },
      { type: "setVitals", source: "server", payload: { vitals: { spo2: 92 }, transitionMs: 0 } },
      {
        type: "setPacingResponse",
        source: "server",
        payload: { pacedVitals: { systolic: 104, diastolic: 62, spo2: 95 } },
      },
    ]);
    for (const effect of effects) {
      expect(EventLogEntrySchema.safeParse(effectLogEntry(AT, effect)).success).toBe(true);
    }
  });

  it("finds the title of the target phase of a proposal and of a phase entry", () => {
    const definition = findBuiltinScenario("als-adult");
    if (definition === undefined) {
      throw new Error("no als-adult");
    }

    expect(phaseTitleOf(definition, "rosc")).toEqual({ en: "ROSC", cs: "ROSC", uk: "ВСК" });
    expect(phaseTitleOf(definition, "no-such-phase")).toBeUndefined();
    expect(
      titleOfEntry(definition, "vf-first-cycle", {
        type: "scenarioTransitionProposed",
        payload: {
          transitionIndex: 1,
          source: "time",
          reason: { en: "x" },
          mode: "auto",
          scenarioMs: 1,
        },
      }),
    ).toEqual({ en: "Asystole", cs: "Asystolie", uk: "Асистолія" });
    expect(
      titleOfEntry(definition, "vf-first-cycle", {
        type: "scenarioTransitionDismissed",
        payload: { transitionIndex: 5, cause: "rejected", scenarioMs: 1 },
      }),
    ).toBeUndefined();
    expect(
      titleOfEntry(definition, "vf-first-cycle", {
        type: "scenarioModeChanged",
        payload: { mode: "ask", scenarioMs: 1 },
      }),
    ).toBeUndefined();
  });
});
