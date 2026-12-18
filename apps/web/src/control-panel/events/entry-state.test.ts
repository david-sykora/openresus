import { describe, expect, it } from "vitest";

import { EventLogEntrySchema } from "@openresus/protocol";

import { lastEntryOf, recordItems, shownEntryTime } from "./entry-state.js";

function recorded(
  seq: number,
  catalogueItemId: string,
  at: number,
): ReturnType<typeof EventLogEntrySchema.parse> {
  return EventLogEntrySchema.parse({
    seq,
    sessionTimeMs: at,
    source: "instructor",
    type: "recordEvent",
    payload: { catalogueItemId },
  });
}

function retraction(seq: number, targetSeq: number): ReturnType<typeof EventLogEntrySchema.parse> {
  return EventLogEntrySchema.parse({
    seq,
    sessionTimeMs: seq * 1000,
    source: "instructor",
    type: "retractEvent",
    payload: { targetSeq },
  });
}

describe("entry state of the event sheet", () => {
  it("gives the entry with the latest effective time that was not retracted", () => {
    const items = recordItems([
      recorded(1, "rosc", 10_000),
      recorded(2, "rosc", 30_000),
      recorded(3, "rosc", 20_000),
      retraction(4, 2),
    ]);

    expect(lastEntryOf(items, "rosc")?.seq).toBe(3);
    expect(lastEntryOf(items, "intubation")).toBeUndefined();
  });

  it("reads the entries of the log that are not manual entries as no item", () => {
    const items = recordItems([
      EventLogEntrySchema.parse({
        seq: 1,
        sessionTimeMs: 1000,
        source: "instructor",
        type: "startRun",
        payload: {},
      }),
      recorded(2, "rosc", 2000),
    ]);

    expect(items.map((item) => item.seq)).toEqual([2]);
  });

  it("shows a run time, or preparation for an entry from before the run", () => {
    const [item] = recordItems([recorded(1, "rosc", 20_000)]);
    if (item === undefined) {
      throw new Error("No item");
    }

    expect(shownEntryTime(item, 10_000)).toEqual({ kind: "run", text: "0:10" });
    expect(shownEntryTime(item, 30_000)).toEqual({ kind: "before" });
    expect(shownEntryTime(item, null)).toEqual({ kind: "before" });
  });
});
