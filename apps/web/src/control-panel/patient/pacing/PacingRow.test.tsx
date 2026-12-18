import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { PacingResponse } from "@openresus/protocol";

import { TranslatorContext } from "../../../i18n/translator-context.js";
import { PacingRow } from "./PacingRow.js";

afterEach(() => {
  cleanup();
});

const RESPONSE: PacingResponse = {
  captureThresholdMa: 70,
  mechanicalCapture: true,
  pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
};

function row(
  response: PacingResponse | undefined,
  onOpen: () => void = () => undefined,
  locale: "en" | "cs" = "en",
): void {
  const translator = createTranslator({ locale, catalogues });
  render(() => (
    <TranslatorContext.Provider value={translator}>
      <PacingRow response={response} onOpen={onOpen} />
    </TranslatorContext.Provider>
  ));
}

describe("PacingRow (MX-32)", () => {
  it("MX-32 PS-01 says the threshold and the mechanical capture in one line with a chevron", () => {
    row(RESPONSE);

    const button = screen.getByRole("button", {
      name: /^Pacing · threshold 70 mA · mechanical capture yes/u,
    });
    expect(button.getAttribute("aria-haspopup")).toBe("dialog");
    expect(button.textContent).toBe("Pacing · threshold 70 mA · mechanical capture yes›");
  });

  it("MX-32 words the line in Czech", () => {
    row(RESPONSE, undefined, "cs");

    expect(
      screen.getByRole("button", { name: /^Stimulace · práh 70 mA · mechanické zachycení ano/u }),
    ).toBeTruthy();
  });

  it("MX-32 PS-01 says mechanical capture no when it is off", () => {
    row({ ...RESPONSE, mechanicalCapture: false, captureThresholdMa: 45 });

    expect(
      screen.getByRole("button", { name: /^Pacing · threshold 45 mA · mechanical capture no/u }),
    ).toBeTruthy();
  });

  it("MX-32 shows only the title before the first snapshot", () => {
    row(undefined);

    expect(screen.getByRole("button", { name: /^Pacing/u }).textContent).toBe("Pacing›");
  });

  it("MX-32 opens the dialog on a tap", () => {
    const onOpen = vi.fn();
    row(RESPONSE, onOpen);

    fireEvent.click(screen.getByRole("button"));

    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
