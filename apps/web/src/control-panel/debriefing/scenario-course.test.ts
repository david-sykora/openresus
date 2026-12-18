import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { findBuiltinScenario } from "@openresus/scenario-engine";
import type { PhaseInstance } from "@openresus/timeline";

import { courseText, keyTasksOf, phaseLaneKind } from "./scenario-course.js";

import type { RunClock } from "../shell/run-clock.js";

const DEFINITION = findBuiltinScenario("als-adult");

function instance(phaseId: string, enteredAtMs: number): PhaseInstance {
  return { phaseId, title: null, enteredAtMs, leftAtMs: null, cause: "auto" };
}

const RUNNING: RunClock = { startedAtMs: 10_000, endedAtMs: null, pauses: [] };
const ENDED: RunClock = { startedAtMs: 10_000, endedAtMs: 130_000, pauses: [] };

describe("DB-01 keyTasksOf", () => {
  it("DB-01 names the key tasks of the file in its order, with their labels and deadlines", () => {
    expect(keyTasksOf(DEFINITION, "cs")).toEqual([
      { id: "first-shock", label: "První výboj (alespoň 150 J)", deadlineMs: 120_000 },
      {
        id: "adrenaline",
        label: "Adrenalin 1 mg intravenózně nebo intraoseálně",
        deadlineMs: 120_000,
      },
      { id: "twelve-lead", label: "Pořídit 12svodové EKG", deadlineMs: undefined },
    ]);
    expect(keyTasksOf(DEFINITION, "en")).toEqual([
      { id: "first-shock", label: "First shock (at least 150 J)", deadlineMs: 120_000 },
      { id: "adrenaline", label: "Adrenaline 1 mg IV or IO", deadlineMs: 120_000 },
      { id: "twelve-lead", label: "Acquire a 12-lead ECG", deadlineMs: undefined },
    ]);
  });

  it("DB-01 has no key task without a file", () => {
    expect(keyTasksOf(undefined, "en")).toEqual([]);
  });
});

describe("DB-01 phaseLaneKind", () => {
  it("DB-01 tells a deterioration, the end of the story and any other phase", () => {
    expect(phaseLaneKind(DEFINITION, "asystole")).toBe("deterioration");
    expect(phaseLaneKind(DEFINITION, "handover")).toBe("end");
    expect(phaseLaneKind(DEFINITION, "rosc")).toBe("normal");
    expect(phaseLaneKind(DEFINITION, "no-such-phase")).toBe("normal");
    expect(phaseLaneKind(undefined, "asystole")).toBe("normal");
  });
});

describe("DB-01 courseText", () => {
  const { t } = createTranslator({ locale: "cs", catalogues });
  const phases = [instance("vf-first-cycle", 10_000), instance("asystole", 70_000)];

  it("DB-01 writes the path, the end of the scenario with its cause and the end of the run", () => {
    expect(
      courseText({
        t,
        definition: DEFINITION,
        phases,
        scenarioEnd: { atMs: 100_000, cause: "finished" },
        clock: ENDED,
      }),
    ).toBe("Dráha: 2 fáze, 1 odbočka. Scénář ukončen v 1:30 (dokončen), běh ukončen v 2:00.");
  });

  it("DB-01 leaves out the part that has not happened yet", () => {
    expect(
      courseText({ t, definition: DEFINITION, phases, scenarioEnd: null, clock: RUNNING }),
    ).toBe("Dráha: 2 fáze, 1 odbočka.");
    expect(
      courseText({
        t,
        definition: DEFINITION,
        phases,
        scenarioEnd: { atMs: 100_000, cause: "stopped" },
        clock: RUNNING,
      }),
    ).toBe("Dráha: 2 fáze, 1 odbočka. Scénář ukončen v 1:30 (ukončil instruktor).");
    expect(courseText({ t, definition: DEFINITION, phases, scenarioEnd: null, clock: ENDED })).toBe(
      "Dráha: 2 fáze, 1 odbočka. Běh ukončen v 2:00.",
    );
  });

  it("DB-01 counts no branch without the file and writes nothing without a phase", () => {
    expect(
      courseText({ t, definition: undefined, phases, scenarioEnd: null, clock: RUNNING }),
    ).toBe("Dráha: 2 fáze, 0 odboček.");
    expect(
      courseText({ t, definition: DEFINITION, phases: [], scenarioEnd: null, clock: RUNNING }),
    ).toBeUndefined();
  });
});
