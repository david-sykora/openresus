import { describe, expect, expectTypeOf, it } from "vitest";

import {
  AttachmentsSchema,
  EcgLeadSetSchema,
  EcgLeadsSchema,
  ElectrodeIdSchema,
  FlagsSchema,
  MAX_PACING_CURRENT_MA,
  PacedVitalsSchema,
  PacingResponseSchema,
} from "./attachments.js";
import { attachmentsInput, flagsInput, pacingResponseInput } from "./fixtures.test-support.js";

import type { Attachments, EcgLeadSet, ElectrodeId } from "./attachments.js";

const ELECTRODES = ["RA", "LA", "RL", "LL", "V", "V1", "V2", "V3", "V4", "V5", "V6"] as const;
const LEAD_SETS = ["none", "limb3", "limb5", "twelveLead"] as const;
const BOOLEAN_ATTACHMENTS = ["pads", "spo2Probe", "nibpCuff", "co2Line", "tempProbe"] as const;

describe("ElectrodeIdSchema", () => {
  it("is exactly RA, LA, RL, LL, V and V1 to V6", () => {
    expect(ElectrodeIdSchema.options).toEqual(ELECTRODES);
  });

  it.each(ELECTRODES)("accepts %s", (id) => {
    expect(ElectrodeIdSchema.parse(id)).toBe(id);
  });

  it.each(["", "v1", "V0", "V7", "ra", "LF", "aVR", 1])("rejects %j", (id) => {
    expect(ElectrodeIdSchema.safeParse(id).success).toBe(false);
  });

  it("ElectrodeId is the inferred union", () => {
    expectTypeOf<ElectrodeId>().toEqualTypeOf<(typeof ELECTRODES)[number]>();
  });
});

describe("EcgLeadSetSchema", () => {
  it("is exactly none, limb3, limb5 and twelveLead", () => {
    expect(EcgLeadSetSchema.options).toEqual(LEAD_SETS);
  });

  it.each(["", "limb4", "12-lead", "twelve-lead", "None", 3])("rejects %j", (set) => {
    expect(EcgLeadSetSchema.safeParse(set).success).toBe(false);
  });

  it("EcgLeadSet is the inferred union", () => {
    expectTypeOf<EcgLeadSet>().toEqualTypeOf<(typeof LEAD_SETS)[number]>();
  });
});

describe("EcgLeadsSchema", () => {
  it.each(LEAD_SETS)("accepts the set %s", (set) => {
    expect(EcgLeadsSchema.parse({ set, off: [] })).toEqual({ set, off: [] });
  });

  it("accepts every electrode listed as off", () => {
    expect(EcgLeadsSchema.parse({ set: "twelveLead", off: [...ELECTRODES] }).off).toEqual(
      ELECTRODES,
    );
  });

  it.each([
    ["a duplicate electrode", { set: "limb3", off: ["RA", "RA"] }],
    ["an unknown electrode", { set: "limb3", off: ["V7"] }],
    ["a missing off list", { set: "limb3" }],
    ["a missing set", { off: [] }],
    ["an unknown set", { set: "limb4", off: [] }],
    ["a non-array off list", { set: "limb3", off: "RA" }],
    ["an extra key", { set: "limb3", off: [], lead: "II" }],
  ])("rejects %s", (_label, value) => {
    expect(EcgLeadsSchema.safeParse(value).success).toBe(false);
  });
});

describe("AttachmentsSchema", () => {
  it("round-trips a realistic set of attachments", () => {
    const parsed = AttachmentsSchema.parse(attachmentsInput());

    expect(parsed).toEqual(attachmentsInput());
    expect(AttachmentsSchema.parse(parsed)).toEqual(parsed);
  });

  it.each(BOOLEAN_ATTACHMENTS)("accepts true and false for %s and rejects other types", (key) => {
    expect(AttachmentsSchema.safeParse({ ...attachmentsInput(), [key]: true }).success).toBe(true);
    expect(AttachmentsSchema.safeParse({ ...attachmentsInput(), [key]: false }).success).toBe(true);
    expect(AttachmentsSchema.safeParse({ ...attachmentsInput(), [key]: 1 }).success).toBe(false);
    expect(AttachmentsSchema.safeParse({ ...attachmentsInput(), [key]: "true" }).success).toBe(
      false,
    );
  });

  it("rejects a missing attachment, an unknown one and an invalid ECG lead state", () => {
    const rest = Object.fromEntries(
      Object.entries(attachmentsInput()).filter(([key]) => key !== "pads"),
    );

    expect(AttachmentsSchema.safeParse(rest).success).toBe(false);
    expect(AttachmentsSchema.safeParse({ ...attachmentsInput(), temp: true }).success).toBe(false);
    expect(
      AttachmentsSchema.safeParse({ ...attachmentsInput(), ecgLeads: { set: "x", off: [] } })
        .success,
    ).toBe(false);
  });

  it("Attachments is inferred from the schema", () => {
    expectTypeOf<Attachments["pads"]>().toEqualTypeOf<boolean>();
    expectTypeOf<Attachments["ecgLeads"]["set"]>().toEqualTypeOf<EcgLeadSet>();
  });
});

describe("FlagsSchema", () => {
  it("round-trips flags", () => {
    expect(FlagsSchema.parse(flagsInput())).toEqual(flagsInput());
  });

  it("accepts cprQuality at 0, 0.5 and 1", () => {
    for (const cprQuality of [0, 0.5, 1]) {
      expect(FlagsSchema.safeParse({ ...flagsInput(), cprQuality }).success).toBe(true);
    }
  });

  it("rejects cprQuality just below 0 and just above 1", () => {
    for (const cprQuality of [-0.01, 1.01, Number.NaN, "1"]) {
      expect(FlagsSchema.safeParse({ ...flagsInput(), cprQuality }).success).toBe(false);
    }
  });

  it.each([
    "cprInProgress",
    "motion",
    "ecgNoise",
    "forceMeasurable",
    "pulsePresent",
    "pacingCaptured",
  ])("requires %s to be a boolean", (key) => {
    expect(FlagsSchema.safeParse({ ...flagsInput(), [key]: true }).success).toBe(true);
    expect(FlagsSchema.safeParse({ ...flagsInput(), [key]: 0 }).success).toBe(false);
    expect(FlagsSchema.safeParse({ ...flagsInput(), [key]: null }).success).toBe(false);
  });

  it("requires forceMeasurable", () => {
    const without: Partial<ReturnType<typeof flagsInput>> = flagsInput();
    delete without.forceMeasurable;

    expect(FlagsSchema.safeParse(without).success).toBe(false);
  });

  it("requires pacingCaptured next to pulsePresent and keeps it out of the settable flags", () => {
    const without: Partial<ReturnType<typeof flagsInput>> = flagsInput();
    delete without.pacingCaptured;

    expect(FlagsSchema.safeParse(without).success).toBe(false);
    expect(FlagsSchema.parse({ ...flagsInput(), pacingCaptured: true }).pacingCaptured).toBe(true);
    expect(Object.keys(FlagsSchema.shape)).toContain("pacingCaptured");
  });

  it("rejects an unknown flag", () => {
    expect(FlagsSchema.safeParse({ ...flagsInput(), shivering: true }).success).toBe(false);
  });
});

describe("PacingResponseSchema", () => {
  it("round-trips a pacing response", () => {
    expect(PacingResponseSchema.parse(pacingResponseInput())).toEqual(pacingResponseInput());
  });

  it("accepts the capture threshold boundaries 0 and 200 mA", () => {
    for (const captureThresholdMa of [0, MAX_PACING_CURRENT_MA]) {
      expect(
        PacingResponseSchema.safeParse({ ...pacingResponseInput(), captureThresholdMa }).success,
      ).toBe(true);
    }
  });

  it("rejects a capture threshold below 0 and above 200 mA", () => {
    for (const captureThresholdMa of [-1, MAX_PACING_CURRENT_MA + 1, Number.NaN, "70"]) {
      expect(
        PacingResponseSchema.safeParse({ ...pacingResponseInput(), captureThresholdMa }).success,
      ).toBe(false);
    }
  });

  it("rejects a non-boolean mechanicalCapture and extra keys", () => {
    expect(
      PacingResponseSchema.safeParse({ ...pacingResponseInput(), mechanicalCapture: "yes" })
        .success,
    ).toBe(false);
    expect(PacingResponseSchema.safeParse({ ...pacingResponseInput(), rateBpm: 60 }).success).toBe(
      false,
    );
  });
});

describe("PacedVitalsSchema", () => {
  it("PM-03 round-trips the paced vitals of the pacing response", () => {
    expect(PacedVitalsSchema.parse(pacingResponseInput().pacedVitals)).toEqual({
      systolic: 90,
      diastolic: 55,
      spo2: 94,
    });
    expect(PacingResponseSchema.parse(pacingResponseInput()).pacedVitals).toEqual({
      systolic: 90,
      diastolic: 55,
      spo2: 94,
    });
  });

  it.each([
    ["systolic", 0, 250],
    ["diastolic", 0, 150],
    ["spo2", 0, 100],
  ] as const)("PM-03 accepts %s at both bounds and rejects one beyond", (field, min, max) => {
    const check = (value: number): boolean =>
      PacedVitalsSchema.safeParse({ ...pacingResponseInput().pacedVitals, [field]: value }).success;

    expect(check(min)).toBe(true);
    expect(check(max)).toBe(true);
    expect(check(min - 1)).toBe(false);
    expect(check(max + 1)).toBe(false);
  });

  it("PM-03 rejects a missing paced vitals object, a missing field, an extra key and a non-number", () => {
    const { pacedVitals, ...withoutPacedVitals } = pacingResponseInput();
    const { spo2, ...withoutSpo2 } = pacedVitals;

    expect(PacingResponseSchema.safeParse(withoutPacedVitals).success).toBe(false);
    expect(PacedVitalsSchema.safeParse(withoutSpo2).success).toBe(false);
    expect(spo2).toBe(94);
    expect(PacedVitalsSchema.safeParse({ ...pacedVitals, mean: 67 }).success).toBe(false);
    expect(PacedVitalsSchema.safeParse({ ...pacedVitals, systolic: "90" }).success).toBe(false);
    expect(PacedVitalsSchema.safeParse({ ...pacedVitals, systolic: Number.NaN }).success).toBe(
      false,
    );
  });
});
