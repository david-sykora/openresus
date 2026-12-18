import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { BUILTIN_SCENARIOS, listItemOf, localizeScenario } from "@openresus/scenario-engine";

import { monitorNeedsOf, previewPhasesOf, ratesOfDefinition } from "./preview-phases-model.js";

import type { PreviewDetailSource, PreviewPhaseSource } from "./preview-phases-model.js";

const EN = createTranslator({ locale: "en", catalogues });
const CS = createTranslator({ locale: "cs", catalogues });
const UK = createTranslator({ locale: "uk", catalogues });

/** A phase of a fixture; fields can be replaced. */
function phase(id: string, overrides: Partial<PreviewPhaseSource> = {}): PreviewPhaseSource {
  return {
    id,
    title: `Title ${id}`,
    deterioration: false,
    rhythmId: "sinus",
    tasks: [],
    transitions: [],
    ...overrides,
  };
}

const FIXTURE: PreviewDetailSource = {
  phases: [
    phase("start", {
      rhythmId: "vf-coarse",
      tasks: [{}, {}],
      transitions: [
        { to: "recovered", label: "Shock", deterioration: false },
        { to: "worse", label: "No shock for 5 minutes", deterioration: true },
        { to: "worse-too", label: "Waiting", deterioration: false },
      ],
    }),
    phase("recovered", { tasks: [{}] }),
    phase("worse", { deterioration: true }),
    phase("worse-too", { deterioration: true, rhythmId: "asystole", tasks: [{}, {}, {}, {}, {}] }),
  ],
};

function builtin(id: string): (typeof BUILTIN_SCENARIOS)[number] {
  const found = BUILTIN_SCENARIOS.find((scenario) => scenario.id === id);
  if (found === undefined) {
    throw new Error(`no built-in scenario ${id}`);
  }
  return found;
}

describe("SI-40 SI-44 the section of the phases is a pure model", () => {
  it("SI-40 SI-44 counts the phases in the heading and lists them in file order", () => {
    const model = previewPhasesOf(EN, FIXTURE, [], new Map());
    expect(model.heading).toBe("Phases and transitions · 4");
    expect(model.rows.map((row) => row.id)).toEqual(["start", "recovered", "worse", "worse-too"]);
    expect(model.rows.map((row) => row.title)).toEqual([
      "Title start",
      "Title recovered",
      "Title worse",
      "Title worse-too",
    ]);
  });

  it("SI-44 gives the same rows twice for the same input and leaves the input as it was", () => {
    const before = JSON.stringify(FIXTURE);
    expect(previewPhasesOf(EN, FIXTURE, [], new Map())).toEqual(
      previewPhasesOf(EN, FIXTURE, [], new Map()),
    );
    expect(JSON.stringify(FIXTURE)).toBe(before);
  });

  it("SI-40 counts a scenario of one phase and one of none", () => {
    expect(previewPhasesOf(EN, { phases: [phase("only")] }, [], new Map()).heading).toBe(
      "Phases and transitions · 1",
    );
    expect(previewPhasesOf(EN, { phases: [] }, [], new Map()).rows).toEqual([]);
  });
});

describe("SI-41 line 2 of a phase: the rhythm, the rate and the number of tasks", () => {
  it("SI-41 writes the rhythm alone for a phase with no rate and no tasks", () => {
    const model = previewPhasesOf(EN, { phases: [phase("a")] }, [], new Map());
    expect(model.rows[0]?.sets).toBe("Sinus rhythm");
  });

  it("SI-41 adds the rate with /min when the phase sets one, and 0 is a rate", () => {
    const detail = { phases: [phase("a"), phase("b")] };
    const rows = previewPhasesOf(EN, detail, [], new Map([["a", 92]])).rows;
    expect(rows[0]?.sets).toBe("Sinus rhythm 92/min");
    expect(rows[1]?.sets).toBe("Sinus rhythm");
    expect(
      previewPhasesOf(EN, { phases: [phase("a")] }, [], new Map([["a", 0]])).rows[0]?.sets,
    ).toBe("Sinus rhythm 0/min");
  });

  it("SI-41 SI-45 adds the number of tasks by the plural rules of the language", () => {
    const detail = (tasks: number): PreviewDetailSource => ({
      phases: [phase("a", { tasks: Array.from({ length: tasks }, () => ({})) })],
    });
    const sets = (translator: typeof EN, tasks: number): string | undefined =>
      previewPhasesOf(translator, detail(tasks), [], new Map([["a", 60]])).rows[0]?.sets;
    expect(sets(EN, 1)).toBe("Sinus rhythm 60/min · 1 task");
    expect(sets(EN, 2)).toBe("Sinus rhythm 60/min · 2 tasks");
    expect(sets(CS, 1)).toMatch(/ · 1 úkol$/u);
    expect(sets(CS, 3)).toMatch(/ · 3 úkoly$/u);
    expect(sets(CS, 5)).toMatch(/ · 5 úkolů$/u);
    expect(sets(UK, 5)).toMatch(/ · 5 завдань$/u);
    expect(sets(UK, 5)).toContain("/хв");
  });
});

describe("SI-41 SI-42 the transitions and the ends", () => {
  const rows = previewPhasesOf(EN, FIXTURE, [], new Map()).rows;

  it("SI-41 writes one line per transition in file order with the title of the target and the label", () => {
    expect(rows[0]?.transitions.map((line) => line.text)).toEqual([
      "→ Title recovered · Shock",
      "→ Title worse · No shock for 5 minutes",
      "→ Title worse-too · Waiting",
    ]);
    expect(rows[0]?.end).toBeUndefined();
  });

  it("SI-41 adds the danger word when the transition or its target is a deterioration, and not otherwise", () => {
    expect(rows[0]?.transitions.map((line) => line.flag)).toEqual([
      undefined,
      "deterioration",
      "deterioration",
    ]);
  });

  it("SI-41 names the target by its id when the phase is not in the list", () => {
    const detail = {
      phases: [phase("a", { transitions: [{ to: "gone", label: "x", deterioration: false }] })],
    };
    expect(previewPhasesOf(EN, detail, [], new Map()).rows[0]?.transitions[0]?.text).toBe(
      "→ gone · x",
    );
  });

  it("SI-42 ends a phase without transitions with one line, and a deterioration phase with the end of the branch", () => {
    expect(rows[1]).toMatchObject({ transitions: [], end: "End of the scenario" });
    expect(rows[2]).toMatchObject({ transitions: [], end: "End of the branch (deterioration)" });
  });

  it("SI-41 SI-42 SI-45 writes the lines in Czech and Ukrainian too", () => {
    const cs = previewPhasesOf(CS, FIXTURE, [], new Map()).rows;
    expect(cs[0]?.transitions[1]?.flag).toBe("zhoršení");
    expect(cs[1]?.end).toBe("Konec scénáře");
    expect(cs[2]?.end).toBe("Konec větve (zhoršení)");
    const uk = previewPhasesOf(UK, FIXTURE, [], new Map()).rows;
    expect(uk[1]?.end).toBe("Кінець сценарію");
    expect(uk[2]?.end).toBe("Кінець гілки (погіршення)");
  });
});

describe("SI-43 what the monitor must be able to do", () => {
  it("SI-43 has no line for a scenario without device actions", () => {
    expect(monitorNeedsOf(EN, [])).toBeUndefined();
    expect(previewPhasesOf(EN, FIXTURE, [], new Map()).monitorNeeds).toBeUndefined();
  });

  // Czech typography keeps the one-letter "a" with the next word (a no-break space).
  it("SI-43 SI-45 says the words of the locked group once each, in their order, with the list format of the language", () => {
    const actions = [
      "twelveLeadAcquired",
      "defibrillate",
      "defibrillate",
      "analysisStarted",
    ] as const;
    expect(monitorNeedsOf(EN, actions)).toBe(
      "The monitor must be able to: defibrillation, AED rhythm analysis, and a 12-lead ECG.",
    );
    expect(monitorNeedsOf(CS, actions)).toBe(
      "Monitor musí umět: defibrilaci, analýzu rytmu AED a\u00a012svodové EKG.",
    );
    expect(monitorNeedsOf(UK, ["pacingChanged"])).toBe("Монітор потребує: кардіостимуляції.");
  });

  it("SI-43 leaves out an action that no word stands for", () => {
    expect(monitorNeedsOf(EN, ["syncChanged"])).toBe(
      "The monitor must be able to: synchronised cardioversion.",
    );
    expect(monitorNeedsOf(EN, ["powerChanged"])).toBeUndefined();
  });
});

describe("SI-41 SI-42 SI-43 two built-in scenarios", () => {
  it("SI-40 SI-41 SI-42 SI-43 lists the 9 phases of ALS adult with rhythm, rate, tasks, transitions and ends", () => {
    const definition = builtin("als-adult");
    const detail = localizeScenario(definition, "en");
    const model = previewPhasesOf(
      EN,
      detail,
      listItemOf(definition, "en").deviceActions,
      ratesOfDefinition(definition),
    );
    expect(model.heading).toBe("Phases and transitions · 9");
    expect(model.rows).toHaveLength(9);
    expect(model.rows[0]?.sets).toMatch(/^.+ · 4 tasks$/u);
    expect(model.rows[0]?.transitions).toHaveLength(3);
    expect(model.rows[0]?.transitions[1]?.flag).toBe("deterioration");
    expect(model.rows[7]).toMatchObject({ end: "End of the scenario", transitions: [] });
    expect(model.rows[8]).toMatchObject({ end: "End of the branch (deterioration)" });
    expect(model.monitorNeeds).toBe(
      "The monitor must be able to: defibrillation, AED rhythm analysis, and a 12-lead ECG.",
    );
  });

  it("SI-43 has no monitor line for a built-in scenario without device actions", () => {
    const definition = builtin("anaphylaxis");
    const model = previewPhasesOf(
      EN,
      localizeScenario(definition, "en"),
      listItemOf(definition, "en").deviceActions,
      ratesOfDefinition(definition),
    );
    expect(model.monitorNeeds).toBeUndefined();
    expect(model.rows.some((row) => row.end === "End of the scenario")).toBe(true);
  });
});

describe("SI-41 the rates of a definition", () => {
  it("SI-41 reads the rate of every phase that sets one and none of the others", () => {
    const rates = ratesOfDefinition({
      phases: [
        { id: "a", patient: { rateBpm: 72 } },
        { id: "b", patient: {} },
      ],
    });
    expect([...rates]).toEqual([["a", 72]]);
  });

  it("SI-41 has no rates without a definition", () => {
    expect(ratesOfDefinition(undefined).size).toBe(0);
  });

  it("SI-41 reads the rates of ALS adult from the built-in definition", () => {
    expect(ratesOfDefinition(builtin("als-adult")).size).toBeGreaterThan(0);
  });
});
