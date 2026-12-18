import { describe, expect, it } from "vitest";

import { PacingResponseSchema } from "@openresus/protocol";

import { changesOf, formOf } from "./pacing-form.js";

const RESPONSE = PacingResponseSchema.parse({
  captureThresholdMa: 70,
  mechanicalCapture: true,
  pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
});

describe("pacing form", () => {
  it("PS-02 shows the snapshot's response while nothing is edited", () => {
    expect(formOf(RESPONSE, {})).toEqual(RESPONSE);
    expect(changesOf(RESPONSE, formOf(RESPONSE, {}))).toBeUndefined();
  });

  it("PS-02 puts the edited fields on top of the snapshot", () => {
    expect(formOf(RESPONSE, { captureThresholdMa: 45, mechanicalCapture: false })).toEqual({
      ...RESPONSE,
      captureThresholdMa: 45,
      mechanicalCapture: false,
    });
  });

  it("PS-02 sends only the changed fields", () => {
    expect(changesOf(RESPONSE, { ...RESPONSE, captureThresholdMa: 45 })).toEqual({
      captureThresholdMa: 45,
    });
    expect(changesOf(RESPONSE, { ...RESPONSE, mechanicalCapture: false })).toEqual({
      mechanicalCapture: false,
    });
  });

  it("PS-02 sends pacedVitals whole when one value of it changed", () => {
    const form = { ...RESPONSE, pacedVitals: { ...RESPONSE.pacedVitals, spo2: 88 } };

    expect(changesOf(RESPONSE, form)).toEqual({
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 88 },
    });
  });

  it("PS-02 sends nothing for a field set back to the snapshot's value", () => {
    expect(changesOf(RESPONSE, { ...RESPONSE, captureThresholdMa: 70 })).toBeUndefined();
  });

  it("PS-02 sends several changed fields in one payload", () => {
    const form = {
      captureThresholdMa: 0,
      mechanicalCapture: false,
      pacedVitals: { systolic: 250, diastolic: 150, spo2: 100 },
    };

    expect(changesOf(RESPONSE, form)).toEqual(form);
  });
});
