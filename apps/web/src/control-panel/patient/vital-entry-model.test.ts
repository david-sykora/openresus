import { describe, expect, it, vi } from "vitest";

import { syncEntryDraft, tryApplyEntry } from "./vital-entry-model.js";

import type { VitalEntryRequest } from "./vital-entry-model.js";

describe("vital-entry-model", () => {
  it("syncs a single draft and clears the diastolic field", () => {
    const setDraft = vi.fn();
    const setDraftDia = vi.fn();
    const setInvalid = vi.fn();
    syncEntryDraft(
      {
        kind: "single",
        name: "SpO2",
        value: 98,
        bounds: { min: 0, max: 100, step: 1 },
        onApply: (): void => undefined,
      },
      { draft: () => "", draftDia: () => "", setDraft, setDraftDia, setInvalid },
    );
    expect(setInvalid).toHaveBeenCalledWith(false);
    expect(setDraft).toHaveBeenCalledWith("98");
    expect(setDraftDia).toHaveBeenCalledWith("");
  });

  it("syncs blood-pressure drafts and ignores a closed dialog", () => {
    const setDraft = vi.fn();
    const setDraftDia = vi.fn();
    const setInvalid = vi.fn();
    syncEntryDraft(undefined, {
      draft: () => "",
      draftDia: () => "",
      setDraft,
      setDraftDia,
      setInvalid,
    });
    expect(setDraft).not.toHaveBeenCalled();
    syncEntryDraft(
      {
        kind: "bloodPressure",
        unit: "mmHg",
        systolic: 120,
        diastolic: 80,
        onApply: (): void => undefined,
      },
      { draft: () => "", draftDia: () => "", setDraft, setDraftDia, setInvalid },
    );
    expect(setDraft).toHaveBeenCalledWith("120");
    expect(setDraftDia).toHaveBeenCalledWith("80");
  });

  it("applies a valid single entry and marks invalid input", () => {
    const onApply = vi.fn();
    const onClose = vi.fn();
    const setInvalid = vi.fn();
    const request: VitalEntryRequest = {
      kind: "single",
      name: "SpO2",
      value: 98,
      bounds: { min: 0, max: 100, step: 1 },
      onApply,
    };
    tryApplyEntry(request, "x", "", setInvalid, onClose);
    expect(setInvalid).toHaveBeenCalledWith(true);
    expect(onApply).not.toHaveBeenCalled();
    tryApplyEntry(request, "101", "", setInvalid, onClose);
    expect(onApply).not.toHaveBeenCalled();
    tryApplyEntry(request, "97", "", setInvalid, onClose);
    expect(onApply).toHaveBeenCalledWith(97);
    expect(onClose).toHaveBeenCalled();
  });

  it("applies blood pressure only when diastolic is at or below systolic", () => {
    const onApply = vi.fn();
    const onClose = vi.fn();
    const setInvalid = vi.fn();
    const request: VitalEntryRequest = {
      kind: "bloodPressure",
      unit: "mmHg",
      systolic: 120,
      diastolic: 80,
      onApply,
    };
    tryApplyEntry(request, "80", "120", setInvalid, onClose);
    expect(setInvalid).toHaveBeenCalledWith(true);
    expect(onApply).not.toHaveBeenCalled();
    tryApplyEntry(request, "118", "76", setInvalid, onClose);
    expect(onApply).toHaveBeenCalledWith(118, 76);
    expect(onClose).toHaveBeenCalled();
  });
});
