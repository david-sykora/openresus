import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { EventLogEntrySchema } from "@openresus/protocol";
import { BUILTIN_EVENT_CATALOGUE, foldTimeline } from "@openresus/timeline";

import { entryLabel } from "./entry-text.js";
import { formatRunTime, shownRunTime } from "./format-run-time.js";
import { eventName } from "./message-keys.js";

describe("formatRunTime", () => {
  it("formats 0:00, 1:59, 2:00, 59:59 and the next second as 1:00:00", () => {
    expect(formatRunTime(0)).toBe("0:00");
    expect(formatRunTime(119_000)).toBe("1:59");
    expect(formatRunTime(120_000)).toBe("2:00");
    expect(formatRunTime(3_599_000)).toBe("59:59");
    expect(formatRunTime(3_600_000)).toBe("1:00:00");
  });

  it("keeps a negative elapsed time at 0:00", () => {
    expect(formatRunTime(-1)).toBe("0:00");
  });
});

describe("shownRunTime", () => {
  it("shows the preparation word before the run started and in preparation", () => {
    expect(shownRunTime(5_000, 10_000)).toEqual({ kind: "before" });
    expect(shownRunTime(5_000, null)).toEqual({ kind: "before" });
  });

  it("leaves the paused time out of the run time of a log row", () => {
    const pauses = [{ startMs: 40_000, endMs: 70_000 }];
    expect(shownRunTime(25_000, 10_000, pauses)).toEqual({ kind: "run", text: "0:15" });
    expect(shownRunTime(100_000, 10_000, pauses)).toEqual({ kind: "run", text: "1:00" });
    expect(shownRunTime(100_000, 10_000)).toEqual({ kind: "run", text: "1:30" });
  });
});

describe("entry labels", () => {
  const { t } = createTranslator({ locale: "en", catalogues });

  it("resolves every built-in event label", () => {
    for (const item of BUILTIN_EVENT_CATALOGUE.items) {
      const label = eventName(t, item.labelKey);
      expect(typeof label).toBe("string");
      expect(label).not.toBe(item.labelKey);
    }
  });

  it("names adrenaline with its dose and route", () => {
    const entry = EventLogEntrySchema.parse({
      seq: 1,
      sessionTimeMs: 0,
      source: "instructor",
      type: "recordEvent",
      payload: { catalogueItemId: "adrenaline", doseText: "1 mg", route: "iv" },
    });
    const item = foldTimeline([entry]).find((candidate) => candidate.seq === 1);
    if (item === undefined) {
      throw new Error("The adrenaline entry did not fold into a timeline item");
    }
    expect(entryLabel(t, item)).toBe("Adrenaline 1 mg i.v.");
  });
});
