import { cleanup, fireEvent, render, screen, within } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { TranslatorContext } from "../../i18n/translator-context.js";
import { VitalEntryDialog } from "./VitalEntryDialog.js";

import type { VitalEntryRequest } from "./vital-entry-model.js";

afterEach(() => {
  cleanup();
});

const translator = createTranslator({ locale: "en", catalogues });

describe("PV-10 the blood pressure entry dialog", () => {
  function typeInto(request: VitalEntryRequest, systolic: string, diastolic: string): void {
    render(() => (
      <TranslatorContext.Provider value={translator}>
        <VitalEntryDialog request={request} applyLabel="Apply" onClose={() => undefined} />
      </TranslatorContext.Provider>
    ));
    const dialog = screen.getByRole("dialog");
    fireEvent.input(within(dialog).getByLabelText("Systolic"), { target: { value: systolic } });
    fireEvent.input(within(dialog).getByLabelText("Diastolic"), { target: { value: diastolic } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
  }

  function request(onApply: (systolic: number, diastolic: number) => void): VitalEntryRequest {
    return { kind: "bloodPressure", unit: "kPa", systolic: 16, diastolic: 10.7, onApply };
  }

  it.each([
    ["33.3", "20", [33.3, 20]],
    ["0", "0", [0, 0]],
  ])("PV-10 accepts %s / %s kPa, the protocol bounds", (systolic, diastolic, applied) => {
    const onApply = vi.fn();
    typeInto(request(onApply), systolic, diastolic);
    expect(onApply).toHaveBeenCalledWith(...applied);
  });

  it.each([
    ["33.4", "20", "systolic above 250 mmHg"],
    ["33.3", "20.1", "diastolic above 150 mmHg"],
    ["10", "11", "diastolic above systolic"],
    ["-0.1", "0", "negative"],
  ])("PV-10 rejects %s / %s kPa: %s", (systolic, diastolic) => {
    const onApply = vi.fn();
    typeInto(request(onApply), systolic, diastolic);
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe(
      "Range 0–33.3 / 20.0 · the diastolic must not exceed the systolic",
    );
  });
});
