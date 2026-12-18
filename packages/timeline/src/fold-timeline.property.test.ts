import {
  array,
  assert as assertProperty,
  constantFrom,
  integer,
  property,
  record,
} from "fast-check";
import { describe, expect, it } from "vitest";

import type { EventLogEntry } from "@openresus/protocol";

import { BUILTIN_EVENT_CATALOGUE } from "./builtin-event-catalogue.js";
import { foldCategoryNotes } from "./category-notes.js";
import { drugTally } from "./drug-tally.js";
import { entry } from "./entry-fixtures.test-support.js";
import { foldTimeline } from "./fold-timeline.js";

import type { Arbitrary } from "fast-check";

// Fixed seed: a failing run can be repeated exactly (TE-04).
const PROPERTY_SEED = 20_261_013;
const RUNS = 200;
const MAX_ENTRIES = 30;
const MAX_TIME_MS = 100_000;

const OPERATIONS = [
  "record",
  "recordNote",
  "amendTime",
  "amendDose",
  "retract",
  "annotate",
  "note",
  "mark",
  "startRun",
] as const;

type Operation = (typeof OPERATIONS)[number];

/** One entry to build: what it is, a number that picks target and values, and where it arrives. */
interface Step {
  readonly operation: Operation;
  readonly pick: number;
  readonly timeMs: number;
  readonly arrival: number;
}

const stepArbitrary: Arbitrary<Step> = record({
  operation: constantFrom(...OPERATIONS),
  pick: integer({ min: 0, max: 1000 }),
  timeMs: integer({ min: 0, max: MAX_TIME_MS }),
  arrival: integer({ min: 0, max: 1_000_000 }),
});

const ITEM_IDS = ["adrenaline", "amiodarone", "atropine", "rosc", "ems-called"] as const;
const CATEGORY_IDS = ["airway", "breathing", "team-work"] as const;
const NOTES = ["", "first", "second"] as const;

function payloadOf(step: Step, seq: number): Readonly<Record<string, unknown>> {
  // A target may be missing, later or of a wrong type on purpose: the fold ignores such a correction.
  const targetSeq = 1 + (step.pick % Math.max(seq, 1));
  switch (step.operation) {
    case "record":
      return {
        catalogueItemId: ITEM_IDS[step.pick % ITEM_IDS.length],
        doseText: `${String(step.pick)} mg`,
        occurredAtMs: step.timeMs,
      };
    case "recordNote":
      return { text: `note ${String(step.pick)}` };
    case "amendTime":
      return { targetSeq, occurredAtMs: step.timeMs };
    case "amendDose":
      return { targetSeq, doseText: `${String(step.pick)} ml` };
    case "retract":
      return { targetSeq };
    case "annotate":
      return { targetSeq, text: `comment ${String(step.pick)}` };
    case "note":
      return {
        categoryId: CATEGORY_IDS[step.pick % CATEGORY_IDS.length],
        text: NOTES[step.pick % NOTES.length],
      };
    case "mark":
      return { criterionId: "head-tilt", mark: "met", atMs: step.timeMs };
    case "startRun":
      return {};
  }
}

/** The entry type an operation writes. */
function typeOf(operation: Operation): string {
  switch (operation) {
    case "record":
    case "recordNote":
      return "recordEvent";
    case "amendTime":
    case "amendDose":
      return "amendEvent";
    case "retract":
      return "retractEvent";
    case "annotate":
      return "annotateEvent";
    case "note":
      return "setCategoryNote";
    case "mark":
      return "markCriterion";
    case "startRun":
      return "startRun";
  }
}

/** Orders by one number, then by another. */
function ordered(primary: number, secondary: number): number {
  return primary === 0 ? secondary : primary;
}

/** An entry with the number that says when it arrives. */
interface ArrivingEntry {
  readonly entry: EventLogEntry;
  readonly arrival: number;
}

/** Step `n` is the entry with `seq` n + 1. */
function arrivingOf(steps: readonly Step[]): readonly ArrivingEntry[] {
  return steps.map((step, index) => ({
    entry: entry(index + 1, typeOf(step.operation), payloadOf(step, index + 1)),
    arrival: step.arrival,
  }));
}

/** The log in `seq` order. */
function logOf(steps: readonly Step[]): readonly EventLogEntry[] {
  return arrivingOf(steps).map((arriving) => arriving.entry);
}

/** The same entries in the order of the `arrival` numbers. */
function arrivalOrder(steps: readonly Step[]): readonly EventLogEntry[] {
  return [...arrivingOf(steps)]
    .sort((left, right) => ordered(left.arrival - right.arrival, left.entry.seq - right.entry.seq))
    .map((arriving) => arriving.entry);
}

const stepsArbitrary = array(stepArbitrary, { maxLength: MAX_ENTRIES });

describe("fold of the event log", () => {
  it("gives the same timeline whatever order the entries arrive in", () => {
    assertProperty(
      property(stepsArbitrary, (steps) => {
        expect(foldTimeline(arrivalOrder(steps))).toEqual(foldTimeline(logOf(steps)));
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("gives the same category notes whatever order the entries arrive in", () => {
    assertProperty(
      property(stepsArbitrary, (steps) => {
        expect(foldCategoryNotes(arrivalOrder(steps))).toEqual(foldCategoryNotes(logOf(steps)));
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("gives the same drug tally whatever order the entries arrive in", () => {
    assertProperty(
      property(stepsArbitrary, (steps) => {
        const shuffled = drugTally(foldTimeline(arrivalOrder(steps)), BUILTIN_EVENT_CATALOGUE);

        expect(shuffled).toEqual(drugTally(foldTimeline(logOf(steps)), BUILTIN_EVENT_CATALOGUE));
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("returns every entry that is not a correction once, ordered by time and seq", () => {
    assertProperty(
      property(stepsArbitrary, (steps) => {
        const items = foldTimeline(arrivalOrder(steps));
        const expected = steps.filter(
          (step) =>
            !["amendEvent", "retractEvent", "annotateEvent", "setCategoryNote"].includes(
              typeOf(step.operation),
            ),
        );
        const sorted = [...items].sort((left, right) =>
          ordered(left.timeMs - right.timeMs, left.seq - right.seq),
        );

        expect(items).toHaveLength(expected.length);
        expect(new Set(items.map((item) => item.seq)).size).toBe(items.length);
        expect(items).toEqual(sorted);
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });
});
