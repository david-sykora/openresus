import { describe, expect, it } from "vitest";

import manifest from "../../package.json" with { type: "json" };
import * as root from "../index.js";
import * as entry from "./index.js";

describe("twelve-lead entry", () => {
  it("is a subpath export of the package", () => {
    expect(manifest.exports).toMatchObject({
      ".": "./src/index.ts",
      "./twelve-lead": "./src/twelve-lead/index.ts",
    });
  });

  it("exports the history, the record id, the re-sampler, the heart rate and the view", () => {
    expect(Object.keys(entry).toSorted()).toEqual(
      [
        "MIN_HISTORY_RETENTION_MS",
        "PULSE_LOOKBACK_MS",
        "RECORD_SAMPLE_RATE_HZ",
        "RecordsButton",
        "SHEET_COLOURS",
        "SHEET_STROKES",
        "SHOCK_LOOKBACK_MS",
        "TWELVE_LEAD_WINDOW_MS",
        "TwelveLeadError",
        "TwelveLeadSheet",
        "TwelveLeadView",
        "createSignalHistory",
        "fixturePublication",
        "fixtureRecords",
        "heartRateOf",
        "qrsOnsetsOf",
        "recordIdFrom",
        "resampleRecord",
        "resampleSignal",
      ].toSorted(),
    );
  });

  it("keeps the root entry free of JSX: it exports no component of the 12-lead view", () => {
    const names = Object.keys(root);
    for (const name of [
      "TwelveLeadView",
      "TwelveLeadSheet",
      "RecordsButton",
      "createSignalHistory",
    ]) {
      expect(names).not.toContain(name);
    }
  });

  it("gives the window and retention constants the values of the specification", () => {
    expect(entry.TWELVE_LEAD_WINDOW_MS).toBe(10_000);
    expect(entry.MIN_HISTORY_RETENTION_MS).toBe(60_000);
    expect(entry.PULSE_LOOKBACK_MS).toBe(2000);
    expect(entry.SHOCK_LOOKBACK_MS).toBe(10_000);
    expect(entry.RECORD_SAMPLE_RATE_HZ).toBe(500);
  });
});
