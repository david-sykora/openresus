import { describe, expect, expectTypeOf, it } from "vitest";

import { NO_ECG_PATHOLOGY } from "./ecg-pathology.js";
import { snapshotInput } from "./fixtures.test-support.js";
import { PatientSnapshotSchema } from "./patient-snapshot.js";

import type { PatientRhythm } from "./patient-rhythm.js";
import type { PatientSnapshot } from "./patient-snapshot.js";

const SNAPSHOT_KEYS = [
  "seq",
  "sessionTimeMs",
  "rhythm",
  "vitals",
  "attachments",
  "flags",
  "pacingResponse",
  "ecgPathology",
  "respiration",
  "hemodynamics",
];

const NO_PREVIOUS = { preset: "none", stMm: null, stage: null };

describe("PatientSnapshotSchema", () => {
  it("round-trips a realistic snapshot", () => {
    const parsed = PatientSnapshotSchema.parse(snapshotInput());

    expect(parsed).toEqual(snapshotInput());
    expect(PatientSnapshotSchema.parse(JSON.parse(JSON.stringify(parsed)) as unknown)).toEqual(
      parsed,
    );
  });

  it("has exactly the fields of the snapshot", () => {
    expect(Object.keys(PatientSnapshotSchema.shape)).toEqual(SNAPSHOT_KEYS);
  });

  it("carries pacingCaptured next to pulsePresent in the snapshot flags", () => {
    const parsed = PatientSnapshotSchema.parse({
      ...snapshotInput(),
      flags: { ...snapshotInput().flags, pulsePresent: false, pacingCaptured: true },
    });

    expect(parsed.flags.pacingCaptured).toBe(true);
    expect(parsed.flags.pulsePresent).toBe(false);
    expect(Object.keys(parsed.flags)).toContain("pacingCaptured");
  });

  it("rejects a snapshot whose flags lack pacingCaptured", () => {
    const flags = Object.fromEntries(
      Object.entries(snapshotInput().flags).filter(([name]) => name !== "pacingCaptured"),
    );

    expect(PatientSnapshotSchema.safeParse({ ...snapshotInput(), flags }).success).toBe(false);
  });

  it.each([null, "stable", "unstable"])(
    "RP-05 carries the hemodynamic state %j",
    (hemodynamics) => {
      const parsed = PatientSnapshotSchema.parse({ ...snapshotInput(), hemodynamics });

      expect(parsed.hemodynamics).toBe(hemodynamics);
    },
  );

  it.each(["shocked", "", 1])("RP-05 rejects the hemodynamic state %j", (value) => {
    expect(
      PatientSnapshotSchema.safeParse({ ...snapshotInput(), hemodynamics: value }).success,
    ).toBe(false);
  });

  it("accepts the first snapshot: seq 0 at session time 0", () => {
    expect(
      PatientSnapshotSchema.safeParse({ ...snapshotInput(), seq: 0, sessionTimeMs: 0 }).success,
    ).toBe(true);
  });

  it("RP-05 reads a snapshot without the hemodynamic state as unset", () => {
    const { hemodynamics, ...old } = snapshotInput();

    expect(hemodynamics).toBeNull();
    expect(PatientSnapshotSchema.parse(old).hemodynamics).toBeNull();
  });

  it.each(SNAPSHOT_KEYS.filter((key) => key !== "hemodynamics"))(
    "rejects a snapshot without %s",
    (key) => {
      const withoutKey = Object.fromEntries(
        Object.entries(snapshotInput()).filter(([name]) => name !== key),
      );

      expect(PatientSnapshotSchema.safeParse(withoutKey).success).toBe(false);
    },
  );

  it.each([
    ["a negative seq", { seq: -1 }],
    ["a fractional seq", { seq: 1.5 }],
    ["a negative session time", { sessionTimeMs: -1 }],
    ["a fractional session time", { sessionTimeMs: 0.5 }],
    ["an invalid rhythm", { rhythm: { ...snapshotInput().rhythm, category: "none" } }],
    ["invalid vitals", { vitals: { ...snapshotInput().vitals, hr: 301 } }],
    ["invalid attachments", { attachments: { ...snapshotInput().attachments, pads: "on" } }],
    ["invalid flags", { flags: { ...snapshotInput().flags, cprQuality: 2 } }],
    ["an invalid pacing response", { pacingResponse: { captureThresholdMa: 300 } }],
    ["an extra key", { patientName: "n/a" }],
  ])("rejects %s", (_label, override) => {
    expect(PatientSnapshotSchema.safeParse({ ...snapshotInput(), ...override }).success).toBe(
      false,
    );
  });

  it("rejects an extra key nested in the rhythm", () => {
    const snapshot = { ...snapshotInput(), rhythm: { ...snapshotInput().rhythm, extra: 1 } };

    expect(PatientSnapshotSchema.safeParse(snapshot).success).toBe(false);
  });

  it("rejects an invalid or extended respiration", () => {
    const invalid = [
      { seed: -1, startedAtMs: 0 },
      { seed: 1, startedAtMs: 0.5 },
      { seed: 1, startedAtMs: 0, extra: true },
    ];
    for (const respiration of invalid) {
      expect(PatientSnapshotSchema.safeParse({ ...snapshotInput(), respiration }).success).toBe(
        false,
      );
    }
  });

  it("round-trips a snapshot with a pathology, its time and its previous value", () => {
    const ecgPathology = {
      preset: "stemiInferiorRca",
      stMm: 2,
      stage: "hyperacute",
      sinceMs: 9_000,
      previous: { preset: "none", stMm: null, stage: null },
    };
    const parsed = PatientSnapshotSchema.parse({ ...snapshotInput(), ecgPathology });

    expect(parsed.ecgPathology).toEqual(ecgPathology);
  });

  it("the snapshot fixture carries NO_ECG_PATHOLOGY and parses", () => {
    expect(snapshotInput().ecgPathology).toBe(NO_ECG_PATHOLOGY);
    expect(PatientSnapshotSchema.parse(snapshotInput()).ecgPathology).toEqual(NO_ECG_PATHOLOGY);
  });

  it("requires ecgPathology and starts every patient with NO_ECG_PATHOLOGY", () => {
    const withoutPathology = Object.fromEntries(
      Object.entries(snapshotInput()).filter(([name]) => name !== "ecgPathology"),
    );

    expect(PatientSnapshotSchema.safeParse(withoutPathology).success).toBe(false);
    expect(snapshotInput().ecgPathology).toBe(NO_ECG_PATHOLOGY);
  });

  it.each([
    ["an ST value for none", { preset: "none", stMm: 1, stage: null }],
    ["no stage for a STEMI preset", { preset: "stemiAnteroseptal", stMm: 3.5, stage: null }],
    ["an extra key", { preset: "none", stMm: null, stage: null, extra: 1 }],
  ])("rejects a previous value with %s", (_label, previous) => {
    const ecgPathology = { ...NO_ECG_PATHOLOGY, previous };

    expect(PatientSnapshotSchema.safeParse({ ...snapshotInput(), ecgPathology }).success).toBe(
      false,
    );
  });

  it.each([
    ["a missing sinceMs", { preset: "none", stMm: null, stage: null, previous: NO_PREVIOUS }],
    [
      "a negative sinceMs",
      { preset: "none", stMm: null, stage: null, sinceMs: -1, previous: NO_PREVIOUS },
    ],
    ["a missing previous", { preset: "none", stMm: null, stage: null, sinceMs: 0 }],
    [
      "an ST value out of the range",
      { preset: "deWinter", stMm: 5.5, stage: null, sinceMs: 0, previous: NO_PREVIOUS },
    ],
  ])("rejects a snapshot pathology with %s", (_label, ecgPathology) => {
    expect(PatientSnapshotSchema.safeParse({ ...snapshotInput(), ecgPathology }).success).toBe(
      false,
    );
  });

  it("NO_ECG_PATHOLOGY is none, since time 0, with none before it", () => {
    expect(NO_ECG_PATHOLOGY).toEqual({
      preset: "none",
      stMm: null,
      stage: null,
      sinceMs: 0,
      previous: { preset: "none", stMm: null, stage: null },
    });
  });

  it("PatientSnapshot is inferred from the schema", () => {
    expectTypeOf<PatientSnapshot["rhythm"]>().toEqualTypeOf<PatientRhythm>();
    expectTypeOf<PatientSnapshot["seq"]>().toEqualTypeOf<number>();
  });
});
