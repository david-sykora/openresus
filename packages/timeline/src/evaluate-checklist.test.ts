import { describe, expect, it } from "vitest";

import { ChecklistSchema } from "@openresus/protocol";
import type { Checklist, EventLogEntry } from "@openresus/protocol";

import { entry, shockEntry, TEST_DEVICE_INSTANCE_ID } from "./entry-fixtures.test-support.js";
import { evaluateChecklist } from "./evaluate-checklist.js";
import { foldTimeline } from "./fold-timeline.js";

import type { CriterionEvaluation } from "./evaluate-checklist.js";

const LABEL = { en: "Criterion" };

const TEST_LIST_ID = "scenario:test:v1";
const OTHER_LIST_ID = "scenario:other:v1";

/** A checklist whose criteria cover every kind of matcher. */
const CHECKLIST: Checklist = ChecklistSchema.parse({
  id: TEST_LIST_ID,
  version: 1,
  title: { en: "Checklist" },
  categories: [
    { id: "airway", label: { en: "Airway" } },
    { id: "breathing", label: { en: "Breathing" } },
    { id: "circulation", label: { en: "Circulation" } },
    { id: "disability", label: { en: "Disability" } },
  ],
  items: [
    { id: "by-hand", category: "airway", label: LABEL },
    {
      id: "first-shock",
      category: "circulation",
      label: LABEL,
      matcher: { entryType: "defibrillate" },
    },
    {
      id: "third-shock",
      category: "circulation",
      label: LABEL,
      matcher: { entryType: "defibrillate", nth: 3 },
    },
    {
      id: "adrenaline",
      category: "circulation",
      label: LABEL,
      matcher: { entryType: "recordEvent", catalogueItemIds: ["adrenaline"] },
    },
    {
      id: "access",
      category: "circulation",
      label: LABEL,
      matcher: { entryType: "recordEvent", catalogueItemIds: ["iv-access", "io-access"] },
    },
    {
      id: "amiodarone-300",
      category: "circulation",
      label: LABEL,
      matcher: {
        entryType: "recordEvent",
        catalogueItemIds: ["amiodarone"],
        payloadEquals: { doseText: "300 mg" },
      },
    },
    {
      id: "cpr",
      category: "circulation",
      label: LABEL,
      matcher: { entryType: "setFlags", payloadEquals: { "flags.cprInProgress": true } },
    },
    {
      id: "probe",
      category: "breathing",
      label: LABEL,
      matcher: {
        entryType: "setAttachment",
        payloadEquals: { attachment: "spo2Probe", value: true },
      },
    },
  ],
});

function evaluate(
  entries: readonly EventLogEntry[],
  checklist: Checklist = CHECKLIST,
): readonly CriterionEvaluation[] {
  return evaluateChecklist(checklist, foldTimeline(entries));
}

function criterion(
  evaluations: readonly CriterionEvaluation[],
  criterionId: string,
): CriterionEvaluation {
  const found = evaluations.find((candidate) => candidate.criterionId === criterionId);
  if (found === undefined) {
    throw new Error(`No evaluation for ${criterionId}`);
  }
  return found;
}

function mark(seq: number, criterionId: string, markValue: string, atMs?: number): EventLogEntry {
  return entry(seq, "markCriterion", {
    criterionId,
    mark: markValue,
    ...(atMs === undefined ? {} : { atMs }),
  });
}

function adrenaline(seq: number, extra: Readonly<Record<string, unknown>> = {}): EventLogEntry {
  return entry(seq, "recordEvent", { catalogueItemId: "adrenaline", doseText: "1 mg", ...extra });
}

const NOT_DONE = {
  state: "notDone",
  atMs: null,
  source: null,
  evidenceSeq: null,
  autoPending: false,
} as const;

/** One row of the rule table: a log and what the criterion `first-shock` is after it. */
interface RuleCase {
  readonly rule: string;
  readonly entries: readonly EventLogEntry[];
  readonly state: CriterionEvaluation["state"];
  readonly source: CriterionEvaluation["source"];
  readonly autoPending: boolean;
  readonly evidenceSeq: number | null;
}

const RULES: readonly RuleCase[] = [
  {
    rule: "no entry",
    entries: [],
    state: "notDone",
    source: null,
    autoPending: false,
    evidenceSeq: null,
  },
  {
    rule: "a matching entry",
    entries: [shockEntry(2)],
    state: "met",
    source: "auto",
    autoPending: true,
    evidenceSeq: 2,
  },
  {
    rule: "the first of two matching entries",
    entries: [shockEntry(2), shockEntry(5)],
    state: "met",
    source: "auto",
    autoPending: true,
    evidenceSeq: 2,
  },
  {
    rule: "a manual met after the entry",
    entries: [shockEntry(2), mark(3, "first-shock", "met", 3000)],
    state: "met",
    source: "manual",
    autoPending: false,
    evidenceSeq: 2,
  },
  {
    rule: "a manual notMet after the entry",
    entries: [shockEntry(2), mark(3, "first-shock", "notMet", 3000)],
    state: "notMet",
    source: "manual",
    autoPending: false,
    evidenceSeq: null,
  },
  {
    rule: "a clear after the entry",
    entries: [shockEntry(2), mark(3, "first-shock", "clear")],
    state: "notDone",
    source: null,
    autoPending: false,
    evidenceSeq: null,
  },
  {
    rule: "a matching entry after a clear",
    entries: [shockEntry(2), mark(3, "first-shock", "clear"), shockEntry(4)],
    state: "met",
    source: "auto",
    autoPending: true,
    evidenceSeq: 4,
  },
  {
    rule: "a retracted notMet over an entry",
    entries: [
      shockEntry(2),
      mark(3, "first-shock", "notMet", 3000),
      entry(4, "retractEvent", { targetSeq: 3 }),
    ],
    state: "met",
    source: "auto",
    autoPending: true,
    evidenceSeq: 2,
  },
  {
    rule: "a mark on an unknown criterion",
    entries: [mark(2, "unknown-criterion", "met", 2000)],
    state: "notDone",
    source: null,
    autoPending: false,
    evidenceSeq: null,
  },
];

describe("evaluateChecklist: rule table", () => {
  it.each(RULES)("evaluates $rule", ({ entries, state, source, autoPending, evidenceSeq }) => {
    const result = criterion(evaluate(entries), "first-shock");

    expect(result).toMatchObject({ state, source, autoPending, evidenceSeq });
  });
});

describe("evaluateChecklist: states", () => {
  it("returns one evaluation per criterion in checklist order, all not done on an empty log", () => {
    const evaluations = evaluate([]);

    expect(evaluations.map((candidate) => candidate.criterionId)).toEqual(
      CHECKLIST.items.map((item) => item.id),
    );
    expect(evaluations.every((candidate) => candidate.state === "notDone")).toBe(true);
    expect(criterion(evaluations, "by-hand")).toEqual({
      criterionId: "by-hand",
      ...NOT_DONE,
      late: false,
      lateByMs: null,
    });
  });

  it("ticks a criterion with a matcher from the first matching entry, with its effective time", () => {
    const evaluations = evaluate([shockEntry(4), shockEntry(9)]);

    expect(criterion(evaluations, "first-shock")).toMatchObject({
      criterionId: "first-shock",
      state: "met",
      atMs: 4000,
      source: "auto",
      evidenceSeq: 4,
      autoPending: true,
    });
  });

  it("takes the nth matching entry and stays not done until there are n", () => {
    expect(criterion(evaluate([shockEntry(1), shockEntry(2)]), "third-shock").state).toBe(
      "notDone",
    );
    const third = criterion(evaluate([shockEntry(1), shockEntry(2), shockEntry(7)]), "third-shock");

    expect(third.state).toBe("met");
    expect(third.evidenceSeq).toBe(7);
    expect(third.atMs).toBe(7000);
  });

  it("counts the nth in the order of the timeline, so a back-dated entry comes first", () => {
    const evaluations = evaluate([
      adrenaline(1, { occurredAtMs: 5000 }),
      adrenaline(2, { occurredAtMs: 2000 }),
    ]);

    expect(criterion(evaluations, "adrenaline").evidenceSeq).toBe(2);
    expect(criterion(evaluations, "adrenaline").atMs).toBe(2000);
  });

  it("matches the catalogue items of the matcher and no others", () => {
    const evaluations = evaluate([
      entry(1, "recordEvent", { catalogueItemId: "intubation" }),
      entry(2, "recordEvent", { text: "a free note" }),
      entry(3, "recordEvent", { catalogueItemId: "io-access" }),
    ]);

    expect(criterion(evaluations, "access").evidenceSeq).toBe(3);
    expect(criterion(evaluations, "adrenaline").state).toBe("notDone");
  });

  it("compares payload fields, also a nested path, and the entry type", () => {
    const evaluations = evaluate([
      entry(1, "setFlags", { flags: { cprInProgress: false } }),
      entry(2, "setAttachment", { attachment: "spo2Probe", value: false }),
      entry(3, "setAttachment", { attachment: "tempProbe", value: true }),
    ]);
    expect(criterion(evaluations, "cpr").state).toBe("notDone");
    expect(criterion(evaluations, "probe").state).toBe("notDone");

    const ticked = evaluate([
      entry(1, "setFlags", { flags: { cprInProgress: false } }),
      entry(5, "setFlags", { flags: { cprInProgress: true } }),
      entry(6, "setAttachment", { attachment: "spo2Probe", value: true }),
    ]);
    expect(criterion(ticked, "cpr").evidenceSeq).toBe(5);
    expect(criterion(ticked, "probe").evidenceSeq).toBe(6);
  });

  it("reads the dose of a recordEvent after the amendments", () => {
    const wrong = [entry(1, "recordEvent", { catalogueItemId: "amiodarone", doseText: "150 mg" })];
    expect(criterion(evaluate(wrong), "amiodarone-300").state).toBe("notDone");

    const amended = [...wrong, entry(2, "amendEvent", { targetSeq: 1, doseText: "300 mg" })];
    expect(criterion(evaluate(amended), "amiodarone-300").evidenceSeq).toBe(1);

    const spoiled = [
      entry(1, "recordEvent", { catalogueItemId: "amiodarone", doseText: "300 mg" }),
      entry(2, "amendEvent", { targetSeq: 1, doseText: "150 mg" }),
    ];
    expect(criterion(evaluate(spoiled), "amiodarone-300").state).toBe("notDone");
  });

  it("uses the amended time of the evidence", () => {
    const evaluations = evaluate([
      adrenaline(1),
      entry(2, "amendEvent", { targetSeq: 1, occurredAtMs: 500 }),
    ]);

    expect(criterion(evaluations, "adrenaline").atMs).toBe(500);
  });

  it("leaves a criterion without a matcher not done until it is marked", () => {
    const evaluations = evaluate([shockEntry(1), adrenaline(2)]);

    expect(criterion(evaluations, "by-hand")).toEqual({
      criterionId: "by-hand",
      ...NOT_DONE,
      late: false,
      lateByMs: null,
    });
  });
});

describe("evaluateChecklist: retracted evidence", () => {
  it("ignores a retracted entry and takes the next matching one", () => {
    const entries = [adrenaline(1), adrenaline(2), entry(3, "retractEvent", { targetSeq: 1 })];

    expect(criterion(evaluate(entries), "adrenaline").evidenceSeq).toBe(2);
  });

  it("is not done again when the only evidence is retracted", () => {
    const entries = [adrenaline(1), entry(2, "retractEvent", { targetSeq: 1 })];

    expect(criterion(evaluate(entries), "adrenaline")).toMatchObject({
      criterionId: "adrenaline",
      ...NOT_DONE,
    });
  });
});

describe("evaluateChecklist: marks by hand", () => {
  it("marks a criterion without a matcher met by hand, with the time of the mark", () => {
    const evaluations = evaluate([mark(1, "by-hand", "met", 3000)]);

    expect(criterion(evaluations, "by-hand")).toMatchObject({
      criterionId: "by-hand",
      state: "met",
      atMs: 3000,
      source: "manual",
      evidenceSeq: null,
      autoPending: false,
    });
  });

  it("uses the time the mark was written at when it states none", () => {
    expect(criterion(evaluate([mark(6, "by-hand", "met")]), "by-hand").atMs).toBe(6000);
  });

  it("lets a manual met win over the automatic tick, keeps the evidence and is no longer pending", () => {
    const evaluations = evaluate([shockEntry(2), mark(5, "first-shock", "met", 5000)]);

    expect(criterion(evaluations, "first-shock")).toMatchObject({
      criterionId: "first-shock",
      state: "met",
      atMs: 5000,
      source: "manual",
      evidenceSeq: 2,
      autoPending: false,
    });
  });

  it("lets a manual notMet win over the automatic tick, whatever the order", () => {
    const after = evaluate([shockEntry(2), mark(5, "first-shock", "notMet", 5000)]);
    const before = evaluate([mark(1, "first-shock", "notMet", 1000), shockEntry(2)]);

    for (const evaluations of [after, before]) {
      expect(criterion(evaluations, "first-shock")).toMatchObject({
        state: "notMet",
        source: "manual",
        evidenceSeq: null,
        autoPending: false,
      });
    }
    expect(criterion(after, "first-shock").atMs).toBe(5000);
  });

  it("lets the latest mark win by seq, not by the time it states", () => {
    const evaluations = evaluate([
      mark(1, "by-hand", "met", 9000),
      mark(2, "by-hand", "notMet", 1000),
    ]);

    expect(criterion(evaluations, "by-hand")).toMatchObject({ state: "notMet", atMs: 1000 });
  });

  it("clear makes a criterion not done and ignores the automatic matches before it", () => {
    const evaluations = evaluate([shockEntry(2), mark(5, "first-shock", "clear")]);

    expect(criterion(evaluations, "first-shock")).toMatchObject({
      criterionId: "first-shock",
      ...NOT_DONE,
    });
  });

  it("ticks again from a matching entry after the clear", () => {
    const evaluations = evaluate([shockEntry(2), mark(5, "first-shock", "clear"), shockEntry(8)]);

    expect(criterion(evaluations, "first-shock")).toMatchObject({
      criterionId: "first-shock",
      state: "met",
      atMs: 8000,
      source: "auto",
      evidenceSeq: 8,
      autoPending: true,
    });
  });

  it("does not keep evidence from before a clear when the criterion is marked met afterwards", () => {
    const evaluations = evaluate([
      shockEntry(2),
      mark(5, "first-shock", "clear"),
      mark(6, "first-shock", "met", 6000),
    ]);

    expect(criterion(evaluations, "first-shock")).toMatchObject({
      state: "met",
      source: "manual",
      evidenceSeq: null,
    });
  });

  it("counts the nth only among the entries after the clear", () => {
    const evaluations = evaluate([
      shockEntry(1),
      shockEntry(2),
      mark(3, "third-shock", "clear"),
      shockEntry(4),
      shockEntry(5),
    ]);

    expect(criterion(evaluations, "third-shock").state).toBe("notDone");
  });

  it("ignores a retracted mark", () => {
    const entries = [
      shockEntry(1),
      mark(2, "first-shock", "notMet", 2000),
      entry(3, "retractEvent", { targetSeq: 2 }),
    ];

    expect(criterion(evaluate(entries), "first-shock")).toMatchObject({
      state: "met",
      source: "auto",
      autoPending: true,
    });
  });

  it("ignores a retracted clear, so the earlier evidence counts again", () => {
    const entries = [
      shockEntry(1),
      mark(2, "first-shock", "clear"),
      entry(3, "retractEvent", { targetSeq: 2 }),
    ];

    expect(criterion(evaluate(entries), "first-shock").evidenceSeq).toBe(1);
  });

  it("falls back to the earlier mark when the latest one is retracted", () => {
    const entries = [
      mark(1, "by-hand", "met", 1000),
      mark(2, "by-hand", "notMet", 2000),
      entry(3, "retractEvent", { targetSeq: 2 }),
    ];

    expect(criterion(evaluate(entries), "by-hand")).toMatchObject({ state: "met", atMs: 1000 });
  });

  it("ignores a mark on a criterion the checklist does not have", () => {
    const evaluations = evaluate([mark(1, "unknown-criterion", "met", 1000)]);

    expect(evaluations).toHaveLength(CHECKLIST.items.length);
    expect(evaluations.every((candidate) => candidate.state === "notDone")).toBe(true);
  });

  it("keeps the marks of different criteria apart", () => {
    const evaluations = evaluate([
      mark(1, "by-hand", "met", 1000),
      mark(2, "adrenaline", "notMet", 2000),
    ]);

    expect(criterion(evaluations, "by-hand").state).toBe("met");
    expect(criterion(evaluations, "adrenaline").state).toBe("notMet");
    expect(criterion(evaluations, "access").state).toBe("notDone");
  });
});

describe("evaluateChecklist: preparation and determinism", () => {
  it("counts entries from preparation like any other entry, for a tick and for a mark", () => {
    // The function knows no run: an entry with a small time is one from before the run.
    const evaluations = evaluate([
      adrenaline(1, { occurredAtMs: 0 }),
      mark(2, "by-hand", "met", 0),
    ]);

    expect(criterion(evaluations, "adrenaline")).toMatchObject({
      state: "met",
      atMs: 0,
      source: "auto",
      autoPending: true,
    });
    expect(criterion(evaluations, "by-hand")).toMatchObject({ state: "met", atMs: 0 });
  });

  it("gives the same result for any order of the same items", () => {
    const entries = [
      shockEntry(1),
      adrenaline(2),
      mark(3, "first-shock", "clear"),
      shockEntry(4),
      mark(5, "by-hand", "met", 5000),
      adrenaline(6, { occurredAtMs: 500 }),
      entry(7, "retractEvent", { targetSeq: 2 }),
      entry(8, "recordEvent", { catalogueItemId: "iv-access" }),
    ];
    const items = foldTimeline(entries);
    const expected = evaluateChecklist(CHECKLIST, items);

    const reversed = [...items].reverse();
    const rotated = [...items.slice(3), ...items.slice(0, 3)];
    const interleaved = [
      ...items.filter((_, index) => index % 2 === 0),
      ...items.filter((_, index) => index % 2 === 1),
    ];
    for (const order of [reversed, rotated, interleaved]) {
      expect(evaluateChecklist(CHECKLIST, order)).toEqual(expected);
    }
  });

  it("does not change its input", () => {
    const items = foldTimeline([shockEntry(1), adrenaline(2)]);
    const before = JSON.stringify(items);

    evaluateChecklist(CHECKLIST, items);

    expect(JSON.stringify(items)).toBe(before);
  });
});

describe("evaluateChecklist: change of list during the run", () => {
  function select(seq: number, checklistId: string | null): EventLogEntry {
    return entry(seq, "selectChecklist", { checklistId });
  }

  it("FD-05 counts only the marks logged after the latest selectChecklist entry that selected the list", () => {
    const evaluations = evaluate([
      select(1, TEST_LIST_ID),
      mark(2, "by-hand", "met", 2000),
      select(3, OTHER_LIST_ID),
      select(4, TEST_LIST_ID),
      mark(5, "cpr", "met", 5000),
    ]);

    expect(criterion(evaluations, "by-hand")).toMatchObject(NOT_DONE);
    expect(criterion(evaluations, "cpr")).toMatchObject({
      state: "met",
      source: "manual",
      atMs: 5000,
    });
  });

  it("FD-05 ignores the marks of a list selected before and keeps them in the log", () => {
    const entries = [
      select(1, TEST_LIST_ID),
      mark(2, "by-hand", "met", 2000),
      select(3, OTHER_LIST_ID),
    ];
    // The log is append-only: the mark is still an item, the other list's evaluation does not use it.
    expect(foldTimeline(entries).some((item) => item.entry.type === "markCriterion")).toBe(true);
    const evaluations = evaluate([...entries, select(4, TEST_LIST_ID)]);
    expect(criterion(evaluations, "by-hand")).toMatchObject(NOT_DONE);
  });

  it("FD-05 keeps a mark logged after the selection of its list", () => {
    const evaluations = evaluate([select(1, TEST_LIST_ID), mark(2, "by-hand", "met", 2000)]);
    expect(criterion(evaluations, "by-hand")).toMatchObject({ state: "met", atMs: 2000 });
  });

  it("FD-05 keeps all marks of a list that no selectChecklist entry of the log selected", () => {
    const evaluations = evaluate([select(1, OTHER_LIST_ID), mark(2, "by-hand", "met", 2000)]);
    expect(criterion(evaluations, "by-hand")).toMatchObject({ state: "met", atMs: 2000 });
  });

  it("FD-05 still ticks a criterion from an entry logged before the change of list", () => {
    const evaluations = evaluate([
      adrenaline(1),
      select(2, OTHER_LIST_ID),
      select(3, TEST_LIST_ID),
    ]);
    expect(criterion(evaluations, "adrenaline")).toMatchObject({ state: "met", source: "auto" });
  });

  it("FD-05 counts a mark right after the selection and ignores one logged before a selection of nothing", () => {
    const evaluations = evaluate([
      mark(1, "by-hand", "met", 1000),
      select(2, TEST_LIST_ID),
      mark(3, "cpr", "met", 3000),
      select(4, null),
      select(5, TEST_LIST_ID),
    ]);
    expect(criterion(evaluations, "by-hand")).toMatchObject(NOT_DONE);
    expect(criterion(evaluations, "cpr")).toMatchObject(NOT_DONE);
  });
});

function shockAt(
  seq: number,
  energyJ: number,
  overrides: Readonly<Record<string, unknown>> = {},
): EventLogEntry {
  return entry(
    seq,
    "defibrillate",
    { energyJ, synchronized: false, shockNumber: 1, at: seq * 1000, ...overrides },
    { source: "device", deviceInstanceId: TEST_DEVICE_INSTANCE_ID },
  );
}

function lowerBoundChecklist(bound: number): Checklist {
  return ChecklistSchema.parse({
    id: "scenario:test:v1",
    version: 1,
    title: { en: "Test" },
    categories: [{ id: "vf", label: { en: "VF" } }],
    items: [
      {
        id: "shock-enough",
        category: "vf",
        label: { en: "Shock" },
        matcher: { entryType: "defibrillate", payloadAtLeast: { energyJ: bound } },
      },
    ],
  });
}

describe("evaluateChecklist: payloadAtLeast (SC-05)", () => {
  it.each([
    [150, 200, "met"],
    [150, 150, "met"],
    [150, 149, "notDone"],
    [150, 120, "notDone"],
    [4 * 20, 80, "met"],
    [4 * 20, 79, "notDone"],
  ])("SC-05 a bound of %d J against a shock of %d J is %s", (bound, energyJ, state) => {
    const evaluations = evaluate([shockAt(2, energyJ)], lowerBoundChecklist(bound));

    expect(criterion(evaluations, "shock-enough").state).toBe(state);
  });

  it("SC-05 skips a shock that is too weak and ticks from the next strong one", () => {
    const evaluations = evaluate(
      [shockAt(2, 120), shockAt(3, 200), shockAt(4, 200)],
      lowerBoundChecklist(150),
    );

    expect(criterion(evaluations, "shock-enough")).toMatchObject({
      state: "met",
      evidenceSeq: 3,
      atMs: 3000,
    });
  });

  it("SC-05 combines payloadAtLeast with payloadEquals and nth", () => {
    const checklist = ChecklistSchema.parse({
      id: "scenario:test:v1",
      version: 1,
      title: { en: "Test" },
      categories: [{ id: "vf", label: { en: "VF" } }],
      items: [
        {
          id: "sync-shock",
          category: "vf",
          label: { en: "Synchronised shock" },
          matcher: {
            entryType: "defibrillate",
            payloadEquals: { synchronized: true },
            payloadAtLeast: { energyJ: 100 },
            nth: 2,
          },
        },
      ],
    });
    const synced = (seq: number, energyJ: number): EventLogEntry =>
      shockAt(seq, energyJ, { synchronized: true });

    expect(
      criterion(evaluate([synced(1, 100), shockAt(2, 200)], checklist), "sync-shock").state,
    ).toBe("notDone");
    expect(
      criterion(evaluate([synced(1, 100), synced(2, 50), synced(3, 150)], checklist), "sync-shock"),
    ).toMatchObject({
      state: "met",
      evidenceSeq: 3,
    });
  });

  it("SC-05 a field the payload does not have, or a non-number, does not meet the bound", () => {
    const checklist = ChecklistSchema.parse({
      id: "scenario:test:v1",
      version: 1,
      title: { en: "Test" },
      categories: [{ id: "vf", label: { en: "VF" } }],
      items: [
        {
          id: "x",
          category: "vf",
          label: { en: "X" },
          matcher: {
            entryType: "defibrillate",
            payloadAtLeast: { missingField: 0, synchronized: 0 },
          },
        },
      ],
    });

    expect(criterion(evaluate([shockAt(2, 200)], checklist), "x").state).toBe("notDone");
  });
});

function phaseEntered(seq: number, toPhaseId: string, sessionTimeMs: number): EventLogEntry {
  return entry(
    seq,
    "scenarioPhaseEntered",
    { fromPhaseId: null, toPhaseId, cause: "start", scenarioMs: sessionTimeMs },
    { source: "server", sessionTimeMs },
  );
}

const DEADLINE_MS = 60_000;

function deadlineChecklist(): Checklist {
  return ChecklistSchema.parse({
    id: "scenario:test:v1",
    version: 1,
    title: { en: "Test" },
    categories: [
      { id: "vf", label: { en: "VF" } },
      { id: "rosc", label: { en: "ROSC" } },
    ],
    items: [
      {
        id: "shock",
        category: "vf",
        label: { en: "Shock" },
        matcher: { entryType: "defibrillate" },
        deadline: { kind: "withinMs", ms: DEADLINE_MS, from: "phaseEntry", phaseId: "vf" },
      },
      {
        id: "by-hand",
        category: "vf",
        label: { en: "By hand" },
        deadline: { kind: "withinMs", ms: DEADLINE_MS, from: "phaseEntry", phaseId: "vf" },
      },
      {
        id: "no-deadline",
        category: "rosc",
        label: { en: "Bez limitu" },
        matcher: { entryType: "defibrillate" },
      },
      {
        id: "run-deadline",
        category: "rosc",
        label: { en: "Od startu" },
        matcher: { entryType: "defibrillate" },
        deadline: { kind: "withinMs", ms: 1, from: "runStart" },
      },
    ],
  });
}

function shockLate(seq: number, sessionTimeMs: number): EventLogEntry {
  return entry(
    seq,
    "defibrillate",
    { energyJ: 150, synchronized: false, shockNumber: 1, at: sessionTimeMs },
    { source: "device", deviceInstanceId: TEST_DEVICE_INSTANCE_ID, sessionTimeMs },
  );
}

describe("evaluateChecklist: late (SC-05)", () => {
  const checklist = deadlineChecklist();

  it("SC-05 a criterion met exactly at the deadline is not late", () => {
    const evaluations = evaluate(
      [phaseEntered(1, "vf", 10_000), shockLate(2, 10_000 + DEADLINE_MS)],
      checklist,
    );

    expect(criterion(evaluations, "shock")).toMatchObject({
      state: "met",
      late: false,
      lateByMs: null,
    });
  });

  it("SC-05 a criterion met 1 ms after the deadline is late by 1 ms and stays met", () => {
    const evaluations = evaluate(
      [phaseEntered(1, "vf", 10_000), shockLate(2, 10_000 + DEADLINE_MS + 1)],
      checklist,
    );

    expect(criterion(evaluations, "shock")).toMatchObject({
      state: "met",
      late: true,
      lateByMs: 1,
    });
  });

  it("SC-05 a manual mark after the deadline is late too", () => {
    const evaluations = evaluate(
      [phaseEntered(1, "vf", 10_000), mark(2, "by-hand", "met", 10_000 + DEADLINE_MS + 5_000)],
      checklist,
    );

    expect(criterion(evaluations, "by-hand")).toMatchObject({ late: true, lateByMs: 5_000 });
  });

  it("SC-05 a criterion that is not done or not met is never late", () => {
    const evaluations = evaluate(
      [phaseEntered(1, "vf", 10_000), mark(40, "by-hand", "notMet", 500_000)],
      checklist,
    );

    expect(criterion(evaluations, "shock")).toMatchObject({
      state: "notDone",
      late: false,
      lateByMs: null,
    });
    expect(criterion(evaluations, "by-hand")).toMatchObject({
      state: "notMet",
      late: false,
      lateByMs: null,
    });
  });

  it("SC-05 an unresolved phase entry means no deadline", () => {
    const evaluations = evaluate([shockLate(2, 900_000)], checklist);

    expect(criterion(evaluations, "shock")).toMatchObject({
      state: "met",
      late: false,
      lateByMs: null,
    });
  });

  it("SC-05 a criterion met before its phase was entered is not late", () => {
    const evaluations = evaluate([shockLate(1, 5_000), phaseEntered(2, "vf", 100_000)], checklist);

    expect(criterion(evaluations, "shock")).toMatchObject({ state: "met", late: false });
  });

  it("SC-05 the deadline is measured from the phase entry before the criterion was met", () => {
    const evaluations = evaluate(
      [phaseEntered(1, "vf", 0), phaseEntered(3, "vf", 500_000), shockLate(4, 530_000)],
      checklist,
    );

    expect(criterion(evaluations, "shock")).toMatchObject({ late: false });
  });

  it("SC-05 only a phase entry of the deadline's own phase counts", () => {
    const evaluations = evaluate([phaseEntered(1, "rosc", 0), shockLate(2, 900_000)], checklist);

    expect(criterion(evaluations, "shock")).toMatchObject({ late: false, lateByMs: null });
  });

  it("SC-05 a criterion without a deadline, or with a run-start deadline, is never late", () => {
    const evaluations = evaluate([phaseEntered(1, "vf", 0), shockLate(2, 900_000)], checklist);

    for (const id of ["no-deadline", "run-deadline"]) {
      expect(criterion(evaluations, id)).toMatchObject({
        state: "met",
        late: false,
        lateByMs: null,
      });
    }
  });

  it("the paused time between the phase entry and the criterion does not count", () => {
    const entries = [
      phaseEntered(1, "vf", 10_000),
      entry(2, "runPaused", {}, { sessionTimeMs: 20_000 }),
      entry(3, "runResumed", {}, { sessionTimeMs: 120_000 }),
      shockLate(4, 10_000 + DEADLINE_MS + 100_000),
    ];

    expect(criterion(evaluate(entries, checklist), "shock")).toMatchObject({
      late: false,
      lateByMs: null,
    });
    expect(
      criterion(
        evaluate(
          [...entries, mark(5, "by-hand", "met", 10_000 + DEADLINE_MS + 100_000)],
          checklist,
        ),
        "by-hand",
      ),
    ).toMatchObject({ late: false });
    const longer = [
      phaseEntered(1, "vf", 10_000),
      entry(2, "runPaused", {}, { sessionTimeMs: 20_000 }),
      entry(3, "runResumed", {}, { sessionTimeMs: 120_000 }),
      shockLate(4, 10_000 + DEADLINE_MS + 100_000 + 7_000),
    ];
    expect(criterion(evaluate(longer, checklist), "shock")).toMatchObject({
      late: true,
      lateByMs: 7_000,
    });
  });

  it("SC-05 an evaluation of a checklist without deadlines has late false and lateByMs null", () => {
    expect(criterion(evaluate([shockEntry(1)]), "first-shock")).toMatchObject({
      late: false,
      lateByMs: null,
    });
  });
});
