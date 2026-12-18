import { describe, expect, it } from "vitest";

import { ChecklistIdSchema, SessionTimeMsSchema } from "@openresus/protocol";
import type { EventLogEntry } from "@openresus/protocol";

import { SessionChecklist, rebuildChecklistId } from "./session-checklist.js";

const ALS_ADULT = ChecklistIdSchema.parse("scenario:als-adult:v2");

function selection(checklistId: typeof ALS_ADULT | null): EventLogEntry {
  return {
    seq: 4,
    sessionTimeMs: SessionTimeMsSchema.parse(1000),
    source: "instructor",
    type: "selectChecklist",
    payload: { checklistId },
  };
}

describe("rebuildChecklistId", () => {
  it("gives the checklist of the newest selection", () => {
    expect(rebuildChecklistId(selection(ALS_ADULT))).toBe(ALS_ADULT);
  });

  it("gives none for a selection that cleared it, for no entry and for another entry", () => {
    expect(rebuildChecklistId(selection(null))).toBeNull();
    expect(rebuildChecklistId(undefined)).toBeNull();
    expect(
      rebuildChecklistId({
        seq: 1,
        sessionTimeMs: SessionTimeMsSchema.parse(0),
        source: "server",
        type: "sessionStarted",
        payload: {},
      }),
    ).toBeNull();
  });
});

describe("SessionChecklist", () => {
  it("starts without a checklist, or with the one it is given", () => {
    expect(new SessionChecklist().id()).toBeNull();
    expect(new SessionChecklist(ALS_ADULT).id()).toBe(ALS_ADULT);
  });

  it("follows the checklist of the selected scenario", () => {
    const checklist = new SessionChecklist();

    checklist.select(ALS_ADULT);
    expect(checklist.id()).toBe(ALS_ADULT);
    checklist.select(null);
    expect(checklist.id()).toBeNull();
  });
});
