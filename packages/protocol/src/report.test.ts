import { describe, expect, expectTypeOf, it } from "vitest";

import {
  MAX_SITE_NAME_LENGTH,
  ReportIdSchema,
  ReportKindSchema,
  ReportSiteSchema,
} from "./report.js";

import type { ReportId, ReportKind } from "./report.js";

const REPORT_ID = "423e4567-e89b-42d3-a456-426614174003";
const KINDS = ["twelveLead", "eventSummary", "vitalSigns", "snapshot", "continuous"] as const;

describe("ReportIdSchema", () => {
  it("accepts a UUID and rejects other strings", () => {
    expect(ReportIdSchema.parse(REPORT_ID)).toBe(REPORT_ID);
    expect(ReportIdSchema.safeParse("report-1").success).toBe(false);
    expect(ReportIdSchema.safeParse(1).success).toBe(false);
  });

  it("ReportId is branded", () => {
    expectTypeOf<ReportId>().not.toEqualTypeOf<string>();
  });
});

describe("ReportKindSchema", () => {
  it("is exactly the five report kinds of the device", () => {
    expect(ReportKindSchema.options).toEqual(KINDS);
  });

  it.each(["", "12-lead", "eventsummary", "event-summary", "print", 1])("rejects %j", (kind) => {
    expect(ReportKindSchema.safeParse(kind).success).toBe(false);
  });

  it("ReportKind is the inferred union", () => {
    expectTypeOf<ReportKind>().toEqualTypeOf<(typeof KINDS)[number]>();
  });
});

describe("ReportSiteSchema", () => {
  it("accepts 1 to 14 characters", () => {
    expect(ReportSiteSchema.safeParse("S").success).toBe(true);
    expect(ReportSiteSchema.safeParse("x".repeat(MAX_SITE_NAME_LENGTH)).success).toBe(true);
  });

  it("rejects an empty name, 15 characters and non-strings", () => {
    expect(ReportSiteSchema.safeParse("").success).toBe(false);
    expect(ReportSiteSchema.safeParse("x".repeat(MAX_SITE_NAME_LENGTH + 1)).success).toBe(false);
    expect(ReportSiteSchema.safeParse(1).success).toBe(false);
  });

  it("OQ-214 the limit is the 14 characters of a site name of the setup profiles", () => {
    expect(MAX_SITE_NAME_LENGTH).toBe(14);
  });
});
