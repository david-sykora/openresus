import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { CriterionIdSchema } from "@openresus/protocol";
import type { CriterionEvaluation, KeyTimes } from "@openresus/timeline";

import { keyTaskTiles, keyTiles } from "./key-time-model.js";

const EMPTY: KeyTimes = {
  scenarioStartMs: null,
  phases: [],
  scenarioEnd: null,
  overrides: [],
  cpr: null,
  firstShock: null,
  adrenaline: null,
  shocks: { count: 0, energiesJ: [] },
  rosc: null,
  runLength: { kind: "none", durationMs: 0 },
};

function tiles(times: KeyTimes, locale: "en" | "cs" = "cs"): readonly string[] {
  return keyTiles(createTranslator({ locale, catalogues }).t, times).map(
    (tile) => `${tile.label}|${tile.value}|${tile.detail}`,
  );
}

describe("keyTiles", () => {
  it("DB-02 shows a dash and 'not yet' for a tile without data", () => {
    expect(tiles(EMPTY)).toEqual([
      "Do KPR|–|zatím ne",
      "Do 1. výboje|–|zatím ne",
      "Do adrenalinu|–|zatím ne",
      "Výboje|–|zatím ne",
      "Do ROSC|–|zatím ne",
      "Délka běhu|–|zatím ne",
    ]);
  });

  it("DB-02 shows the run times, the shock energies and the length of a run that goes on", () => {
    const times: KeyTimes = {
      ...EMPTY,
      cpr: { atMs: 55_000, durationMs: 45_000, preparation: false },
      firstShock: { atMs: 130_000, durationMs: 120_000, preparation: false, energyJ: 200 },
      adrenaline: { atMs: 190_000, durationMs: 180_000, preparation: false, doses: 2 },
      shocks: { count: 3, energiesJ: [200, 300, 360] },
      rosc: { atMs: 400_000, durationMs: 390_000, preparation: false },
      runLength: { kind: "running", durationMs: 425_000 },
    };
    expect(tiles(times)).toEqual([
      "Do KPR|0:45|zahájeno v 0:45",
      "Do 1. výboje|2:00|2:00 · 200 J",
      "Do adrenalinu|3:00|3:00 · 2 dávky",
      "Výboje|3|200 · 300 · 360 J",
      "Do ROSC|6:30|ROSC v 6:30",
      "Délka běhu|7:05|probíhá",
    ]);
  });

  it("DB-02 says 'ended' for an ended run and uses the plural of the doses", () => {
    const one: KeyTimes = {
      ...EMPTY,
      adrenaline: { atMs: 1000, durationMs: 1000, preparation: false, doses: 1 },
      runLength: { kind: "ended", durationMs: 90_000 },
    };
    expect(tiles(one)[2]).toBe("Do adrenalinu|0:01|0:01 · 1 dávka");
    expect(tiles(one)[5]).toBe("Délka běhu|1:30|ukončen");
    const five: KeyTimes = {
      ...EMPTY,
      adrenaline: { atMs: 1000, durationMs: 1000, preparation: false, doses: 5 },
    };
    expect(tiles(five)[2]).toBe("Do adrenalinu|0:01|0:01 · 5 dávek");
  });

  it("DB-01 shows an event from preparation as 'preparation'", () => {
    const times: KeyTimes = {
      ...EMPTY,
      cpr: { atMs: 4000, durationMs: 0, preparation: true },
      firstShock: { atMs: 5000, durationMs: 0, preparation: true, energyJ: 150 },
      rosc: { atMs: 6000, durationMs: 0, preparation: true },
    };
    expect(tiles(times).slice(0, 2)).toEqual([
      "Do KPR|příprava|příprava",
      "Do 1. výboje|příprava|příprava · 150 J",
    ]);
    expect(tiles(times)[4]).toBe("Do ROSC|příprava|příprava");
  });

  it("DB-02 reads in English too", () => {
    expect(tiles(EMPTY, "en")[0]).toBe("To CPR|–|not yet");
  });
});

describe("DB-01 keyTaskTiles", () => {
  function evaluation(
    criterionId: string,
    overrides: Partial<CriterionEvaluation> = {},
  ): CriterionEvaluation {
    return {
      criterionId: CriterionIdSchema.parse(criterionId),
      state: "met",
      atMs: 100_000,
      source: "manual",
      evidenceSeq: null,
      autoPending: false,
      late: false,
      lateByMs: null,
      ...overrides,
    };
  }

  const TASKS = [
    { id: "first-shock", label: "První výboj", deadlineMs: 120_000 },
    { id: "twelve-lead", label: "12svodové EKG", deadlineMs: undefined },
  ];

  interface TextOptions {
    readonly scenarioStartMs?: number | null;
    readonly locale?: "en" | "cs";
  }

  function texts(
    evaluations: readonly CriterionEvaluation[],
    options: TextOptions = {},
  ): readonly string[] {
    return keyTaskTiles(createTranslator({ locale: options.locale ?? "cs", catalogues }).t, {
      tasks: TASKS,
      evaluations,
      scenarioStartMs: options.scenarioStartMs === undefined ? 40_000 : options.scenarioStartMs,
      pauses: [],
    }).map((tile) => `${tile.id}|${tile.label}|${tile.value}|${tile.detail}`);
  }

  it("DB-01 gives the time from the start of the scenario to the task and 'on time' within the deadline", () => {
    expect(texts([evaluation("first-shock", { atMs: 140_000 })])).toEqual([
      "task:first-shock|Do První výboj|1:40|do 2:00 od začátku fáze · včas",
      "task:twelve-lead|Do 12svodové EKG|–|neprovedeno",
    ]);
  });

  it("DB-01 says 'late' for a task met after its deadline and nothing for a task without one", () => {
    expect(
      texts([
        evaluation("first-shock", { atMs: 200_000, late: true, lateByMs: 40_000 }),
        evaluation("twelve-lead", { atMs: 100_000 }),
      ]),
    ).toEqual([
      "task:first-shock|Do První výboj|2:40|do 2:00 od začátku fáze · pozdě",
      "task:twelve-lead|Do 12svodové EKG|1:00|",
    ]);
  });

  it("DB-01 leaves the pauses out of the time", () => {
    const [tile] = keyTaskTiles(createTranslator({ locale: "cs", catalogues }).t, {
      tasks: TASKS,
      evaluations: [evaluation("first-shock", { atMs: 140_000 })],
      scenarioStartMs: 40_000,
      pauses: [{ startMs: 60_000, endMs: 90_000 }],
    });
    expect(tile?.value).toBe("1:10");
  });

  it("DB-01 shows 'not done' for a task that is not met, marked not met or has no evaluation, and without a start of the scenario", () => {
    expect(
      texts([
        evaluation("first-shock", { state: "notMet" }),
        evaluation("twelve-lead", { state: "notDone", atMs: null }),
      ]),
    ).toEqual([
      "task:first-shock|Do První výboj|–|neprovedeno",
      "task:twelve-lead|Do 12svodové EKG|–|neprovedeno",
    ]);
    expect(texts([evaluation("first-shock")], { scenarioStartMs: null })[0]).toBe(
      "task:first-shock|Do První výboj|–|neprovedeno",
    );
  });

  it("DB-01 never gives a negative time", () => {
    const [tile] = keyTaskTiles(createTranslator({ locale: "en", catalogues }).t, {
      tasks: TASKS,
      evaluations: [evaluation("first-shock", { atMs: 30_000 })],
      scenarioStartMs: 40_000,
      pauses: [],
    });
    expect(tile?.value).toBe("0:00");
    expect(tile?.label).toBe("To První výboj");
  });
});
