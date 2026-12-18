import { describe, expect, it } from "vitest";

import type { EventLogEntry } from "@openresus/protocol";
import type { TimelineItem } from "@openresus/timeline";

import { correctionShape, initialFields, planCorrection } from "./correction-model.js";
import { STARTED_MS, logEntry, modelOf } from "./debriefing-model.test-support.js";

import type { RunClock } from "../shell/run-clock.js";
import type { CorrectionFields } from "./correction-model.js";

/** Session time now: 100 s of run time have passed. */
const NOW_MS = 110_000;

/** A run that started at {@link STARTED_MS} and was never paused. */
const CLOCK: RunClock = { startedAtMs: STARTED_MS, endedAtMs: null, pauses: [] };
/** The same run with a closed pause of 30 s from 70 s to 100 s of session time. */
const PAUSED: RunClock = { ...CLOCK, pauses: [{ startMs: 70_000, endMs: 100_000 }] };
/** The same run with the pause still open at 70 s of session time. */
const PAUSE_OPEN: RunClock = { ...CLOCK, pauses: [{ startMs: 70_000, endMs: null }] };

function itemOf(entry: EventLogEntry, others: readonly EventLogEntry[] = []): TimelineItem {
  const found = modelOf([entry, ...others]).items.find((candidate) => candidate.seq === entry.seq);
  if (found === undefined) {
    throw new Error("no item");
  }
  return found;
}

const ADRENALINE = logEntry(
  1,
  "recordEvent",
  { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv", occurredAtMs: 57_000 },
  58_000,
);

function plan(
  item: TimelineItem,
  fields: Partial<CorrectionFields>,
  clock: RunClock = CLOCK,
): ReturnType<typeof planCorrection> {
  return planCorrection({
    item,
    clock,
    nowMs: NOW_MS,
    fields: { ...initialFields(item, clock), ...fields },
  });
}

describe("correctionShape", () => {
  it("DB-05 offers time and dose for a drug, time and text for a note, time and text for another drug", () => {
    expect(correctionShape(itemOf(ADRENALINE))).toEqual({ time: true, dose: true, text: false });
    expect(correctionShape(itemOf(logEntry(1, "recordEvent", { text: "Note" }, 20_000)))).toEqual({
      time: true,
      dose: false,
      text: true,
    });
    expect(
      correctionShape(
        itemOf(logEntry(1, "recordEvent", { catalogueItemId: "other-drug", text: "X" }, 20_000)),
      ),
    ).toEqual({ time: true, dose: true, text: true });
  });

  it("DB-05 offers only the time for a procedure or a state", () => {
    expect(
      correctionShape(itemOf(logEntry(1, "recordEvent", { catalogueItemId: "rosc" }, 20_000))),
    ).toEqual({ time: true, dose: false, text: false });
  });
});

describe("initialFields", () => {
  it("DB-05 starts from the run time, the dose and the text as they are now", () => {
    expect(initialFields(itemOf(ADRENALINE), CLOCK)).toEqual({
      time: "0:47",
      dose: "1 mg",
      text: "",
    });
  });

  it("DB-05 leaves the time empty for an entry from preparation", () => {
    const item = itemOf(logEntry(1, "recordEvent", { text: "Before" }, 4000));
    expect(initialFields(item, CLOCK).time).toBe("");
    expect(initialFields(item, { ...CLOCK, startedAtMs: null }).time).toBe("");
  });
});

describe("planCorrection", () => {
  it("DB-05 sends nothing when nothing changed", () => {
    expect(plan(itemOf(ADRENALINE), {})).toEqual({ command: undefined, problems: {} });
  });

  it("DB-05 sends only the changed dose", () => {
    expect(plan(itemOf(ADRENALINE), { dose: "0,5 mg" }).command).toEqual({
      type: "amendEvent",
      targetSeq: 1,
      doseText: "0,5 mg",
    });
  });

  it("DB-05 sends only the changed time, as a session time", () => {
    expect(plan(itemOf(ADRENALINE), { time: "0:45" }).command).toEqual({
      type: "amendEvent",
      targetSeq: 1,
      occurredAtMs: 55_000,
    });
  });

  it("DB-05 reads a time typed as 00:45 or with spaces and sends nothing when it is the same time", () => {
    expect(plan(itemOf(ADRENALINE), { time: " 00:47 " }).command).toBeUndefined();
    expect(plan(itemOf(ADRENALINE), { time: "00:45" }).command).toMatchObject({
      occurredAtMs: 55_000,
    });
  });

  it("DB-05 sends every changed field together and trims the text", () => {
    const note = itemOf(logEntry(1, "recordEvent", { text: "Note" }, 20_000));
    expect(plan(note, { time: "0:05", text: "  Better note " }).command).toEqual({
      type: "amendEvent",
      targetSeq: 1,
      occurredAtMs: 15_000,
      text: "Better note",
    });
  });

  it("DB-05 refuses a time after now, and accepts exactly now", () => {
    expect(plan(itemOf(ADRENALINE), { time: "1:41" }).problems).toEqual({ time: "range" });
    expect(plan(itemOf(ADRENALINE), { time: "1:41" }).command).toBeUndefined();
    expect(plan(itemOf(ADRENALINE), { time: "1:40" }).command).toMatchObject({
      occurredAtMs: 110_000,
    });
  });

  it("DB-05 refuses a time that is not a run time and an emptied time", () => {
    expect(plan(itemOf(ADRENALINE), { time: "soon" }).problems).toEqual({ time: "format" });
    expect(plan(itemOf(ADRENALINE), { time: "" }).problems).toEqual({ time: "empty" });
  });

  it("DB-05 refuses an emptied dose and an emptied note text", () => {
    expect(plan(itemOf(ADRENALINE), { dose: "  " }).problems).toEqual({ dose: "empty" });
    const note = itemOf(logEntry(1, "recordEvent", { text: "Note" }, 20_000));
    expect(plan(note, { text: "" }).problems).toEqual({ text: "empty" });
  });

  it("DB-05 refuses a dose and a text longer than the protocol allows", () => {
    expect(plan(itemOf(ADRENALINE), { dose: "x".repeat(41) }).problems).toEqual({ dose: "empty" });
    expect(plan(itemOf(ADRENALINE), { dose: "x".repeat(40) }).problems).toEqual({});
  });

  it("DB-05 gives a dose back with the problem of another field kept apart", () => {
    const result = plan(itemOf(ADRENALINE), { dose: "2 mg", time: "9:99" });
    expect(result.command).toBeUndefined();
    expect(result.problems).toEqual({ time: "format" });
  });

  it("DB-05 takes a typed time before the run started as a problem", () => {
    const item = itemOf(logEntry(1, "recordEvent", { text: "Before" }, 4000));
    expect(plan(item, { time: "0:05" }, { ...CLOCK, startedAtMs: null }).problems).toEqual({
      time: "format",
    });
  });

  it("DB-05 leaves paused time out of the field and of the sent time after a pause", () => {
    const later = itemOf(
      logEntry(1, "recordEvent", { catalogueItemId: "adrenaline", doseText: "1 mg" }, 105_000),
    );
    // 105 s - 10 s start - 30 s pause = 65 s of run time, not 95 s.
    expect(initialFields(later, PAUSED).time).toBe("1:05");
    expect(plan(later, {}, PAUSED).command).toBeUndefined();
    // 1:10 of run time is reached at 110 s of session time, after the pause.
    expect(plan(later, { time: "1:10" }, PAUSED).command).toMatchObject({ occurredAtMs: 110_000 });
    // 1:11 of run time would be after now (110 s of session time).
    expect(plan(later, { time: "1:11" }, PAUSED).problems).toEqual({ time: "range" });
    // Before the pause nothing is shifted.
    expect(plan(itemOf(ADRENALINE), { time: "0:45" }, PAUSED).command).toMatchObject({
      occurredAtMs: 55_000,
    });
  });

  it("DB-05 stands still during an open pause: an entry inside it shows the run time of its start", () => {
    const inside = itemOf(
      logEntry(1, "recordEvent", { catalogueItemId: "adrenaline", doseText: "1 mg" }, 105_000),
    );
    expect(initialFields(inside, PAUSE_OPEN).time).toBe("1:00");
    expect(plan(inside, {}, PAUSE_OPEN).command).toBeUndefined();
  });

  it("DB-05 does not offer the dose of an item that has none", () => {
    const rosc = itemOf(logEntry(1, "recordEvent", { catalogueItemId: "rosc" }, 20_000));
    expect(plan(rosc, { dose: "1 mg", text: "x" })).toEqual({ command: undefined, problems: {} });
  });
});
