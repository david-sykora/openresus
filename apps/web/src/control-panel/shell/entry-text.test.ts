import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { EventLogEntrySchema } from "@openresus/protocol";
import type { TextLocale } from "@openresus/protocol";
import { foldTimeline } from "@openresus/timeline";
import type { TimelineItem } from "@openresus/timeline";

import { entryLabel } from "./entry-text.js";

interface RecordPayload {
  readonly catalogueItemId: string;
  readonly doseText: string;
  readonly route?: string;
  readonly text?: string;
}

function itemOf(payload: RecordPayload): TimelineItem {
  const entry = EventLogEntrySchema.parse({
    seq: 1,
    sessionTimeMs: 0,
    source: "instructor",
    type: "recordEvent",
    payload,
  });
  const item = foldTimeline([entry]).find((candidate) => candidate.seq === 1);
  if (item === undefined) {
    throw new Error("The entry did not fold into a timeline item");
  }
  return item;
}

function labelIn(locale: TextLocale, payload: RecordPayload): string {
  const { t } = createTranslator({ locale, catalogues });
  return entryLabel(t, itemOf(payload), { checklist: undefined, locale });
}

describe("entry labels: doses", () => {
  it("DB-04 writes a dose of the catalogue in the language of the viewer", () => {
    const payload = { catalogueItemId: "adrenaline", doseText: "0.5 mg", route: "im" };
    expect(labelIn("en", payload)).toBe("Adrenaline 0.5 mg i.m.");
    expect(labelIn("cs", payload)).toBe("Adrenalin 0,5 mg i.m.");
    expect(labelIn("uk", payload)).toBe("Адреналін 0,5 мг в/м");
  });

  it.each(["en", "cs", "uk"] as const)(
    "DB-04 keeps a dose the instructor typed exactly as it was typed in %s",
    (locale) => {
      expect(
        labelIn(locale, {
          catalogueItemId: "other-drug",
          doseText: "1,000 mg",
          route: "iv",
          text: "Paracetamol",
        }),
      ).toContain("1,000 mg");
      expect(labelIn(locale, { catalogueItemId: "other-drug", doseText: "0.5 mg" })).toContain(
        "0.5 mg",
      );
      expect(labelIn(locale, { catalogueItemId: "adrenaline", doseText: "0,5 mg" })).toContain(
        "0,5 mg",
      );
      expect(labelIn(locale, { catalogueItemId: "adrenaline", doseText: "1.000 mg" })).toContain(
        "1.000 mg",
      );
    },
  );

  it("DB-04 keeps the stored dose without the language of the viewer", () => {
    const { t } = createTranslator({ locale: "cs", catalogues });
    expect(entryLabel(t, itemOf({ catalogueItemId: "adrenaline", doseText: "0.5 mg" }))).toBe(
      "Adrenalin 0.5 mg",
    );
  });
});
