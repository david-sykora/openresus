import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { TranslatorContext } from "../../../i18n/translator-context.js";
import { PacingReadout } from "./PacingReadout.js";

import type { PacingRow } from "./pacing-readout.js";

afterEach(() => {
  cleanup();
});

/** A pacer of a model with overdrive, a pause that stops pacing and a rate above 170 ppm. */
const OVERDRIVE_ROW: PacingRow = {
  deviceInstanceId: "323e4567-e89b-42d3-a456-426614174030",
  name: "Second model",
  connected: true,
  pacer: {
    on: true,
    rateBpm: 300,
    currentMa: 150,
    demand: true,
    overdrive: true,
    paused: true,
    pauseKind: "stopped",
  },
};

function readout(rows: readonly PacingRow[]): void {
  render(() => (
    <TranslatorContext.Provider value={createTranslator({ locale: "en", catalogues })}>
      <PacingReadout rows={rows} capture="none" />
    </TranslatorContext.Provider>
  ));
}

/** The same pacer as a model without overdrive reports it (MonitorL15). */
const PLAIN_ROW: PacingRow = {
  ...OVERDRIVE_ROW,
  pacer: {
    on: true,
    rateBpm: 70,
    currentMa: 80,
    demand: true,
    paused: true,
  },
};

describe("PacingReadout of the pacer view", () => {
  it("shows Demand for a demand pacer and the set rate and current of any model", () => {
    readout([PLAIN_ROW]);
    expect(screen.getByText(/Second model/u).textContent).toContain("70");
    expect(screen.getByText(/Second model/u).textContent).toContain("80");
    expect(screen.getByText(/Second model/u).textContent).toContain("Demand");
  });

  it("shows Non-Demand when the view says the pacer is not on demand", () => {
    readout([{ ...PLAIN_ROW, pacer: { ...PLAIN_ROW.pacer, demand: false } }]);
    expect(screen.getByText(/Second model/u).textContent).toContain("Non-Demand");
  });

  it("shows the Paused badge of a pacer that is paused at a quarter of the rate", () => {
    readout([PLAIN_ROW]);
    expect(screen.getByText("Paused")).toBeTruthy();
  });

  it("CC-07 shows OVERDRIVE with the rate and current, and the stopped pause as a stopped pacing", () => {
    readout([OVERDRIVE_ROW]);
    expect(screen.getByText(/Second model/u).textContent).toBe(
      "Second model · OVERDRIVE · 300/min · 150 mA",
    );
    expect(screen.getByText("Pacing stopped")).toBeTruthy();
    expect(screen.queryByText("Paused")).toBeNull();
  });

  it.each([
    [true, "DEMAND"],
    [false, "FIX"],
  ])("CC-07 shows the mode word of a model with overdrive off (demand %s)", (demand, word) => {
    const pacer = { ...OVERDRIVE_ROW.pacer, demand, overdrive: false, paused: false };
    readout([{ ...OVERDRIVE_ROW, pacer }]);
    expect(screen.getByText(/Second model/u).textContent).toBe(
      `Second model · ${word} · 300/min · 150 mA`,
    );
    expect(screen.queryByText("Pacing stopped")).toBeNull();
  });

  it("CC-07 shows the Paused badge of a MonitorC3 pause that is not stopped", () => {
    const pacer = { ...OVERDRIVE_ROW.pacer, pauseKind: "quarterRate" as const };
    readout([{ ...OVERDRIVE_ROW, pacer }]);
    expect(screen.getByText("Paused")).toBeTruthy();
  });
});
