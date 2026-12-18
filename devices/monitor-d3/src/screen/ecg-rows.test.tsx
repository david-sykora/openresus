import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3Mode } from "@openresus/protocol";

import { initialEcgSettings } from "../monitoring/ecg-settings.js";
import { layoutOf } from "./mode-layout.js";
import {
  FULL,
  allByTestId,
  byTestId,
  ecgRowsOf,
  numberAttribute,
  translator,
} from "./screen.test-support.js";
import { monitorWavesOf, rowViewsOf } from "./wave-rows.js";
import { WaveformLabels } from "./WaveformLabels.js";

import type { AutoGain } from "../monitoring/ecg-gain.js";
import type { EcgSettings } from "../monitoring/ecg-settings.js";
import type { RowView } from "./wave-rows.js";

afterEach(cleanup);

/** What a test changes besides the ECG settings. */
interface RowOptions {
  readonly auto1?: AutoGain;
  readonly notchHz?: number;
  readonly locale?: "en" | "cs" | "uk";
}

/** The rows of a mode with the ECG settings in force changed. */
function rowsWith(
  mode: MonitorD3Mode,
  change: Partial<EcgSettings> = {},
  options: RowOptions = {},
): readonly RowView[] {
  const profile = monitorD3FactoryProfile;
  const input = ecgRowsOf(profile);
  const settings = { ...initialEcgSettings(profile), ...change };
  const layout = layoutOf({
    mode,
    monitorPara: profile.manual.monitorPara,
    wave2: monitorWavesOf(profile, settings.leadSet).wave2,
    panelOpen: false,
  });
  return rowViewsOf(
    layout,
    profile,
    { ...input, settings, auto1: options.auto1, notchHz: options.notchHz ?? input.notchHz },
    translator(options.locale ?? "en"),
    () => 0,
  );
}

function labelsOf(row: RowView | undefined): readonly (string | undefined)[] {
  return [row?.ecg?.lead, row?.ecg?.gain, row?.ecg?.filter, row?.ecg?.notch];
}

describe("MonitorD3 ECG row labels from the settings in force", () => {
  it("D3-ECG-020 ECG1 shows the lead, the gain, the filter and the notch label: II, X 1, Therapy, Notch 50 Hz", () => {
    expect(labelsOf(rowsWith("monitor").at(0))).toEqual(["II", "X 1", "Therapy", "Notch 50 Hz"]);
  });

  it("D3-ECG-020 the label line follows the lead, the gain and the filter the trainee changed, not the profile", () => {
    const row = rowsWith("monitor", { ecg1: "aVF", gain1: "x0.25", filter: "monitor" }).at(0);
    expect(labelsOf(row)).toEqual(["aVF", "X 0.25", "Monitor", "Notch 50 Hz"]);
  });

  it("D3-ECG-020 D3-ECG-023 ECG2 shows only its lead and its own gain: V and X 1 at switch-on, then what the knob set", () => {
    const rows = rowsWith("monitor", { leadSet: "fiveLead" });
    expect(labelsOf(rows.at(1))).toEqual(["V", "X 1", undefined, undefined]);
    const set = rowsWith("monitor", {
      leadSet: "fiveLead",
      ecg2: "aVR",
      gain2: "x4",
      gain1: "x0.5",
    });
    expect(labelsOf(set.at(1))).toEqual(["aVR", "X 4", undefined, undefined]);
    expect(labelsOf(set.at(0))[1]).toBe("X 0.5");
  });

  it("D3-ECG-010 with 3-Lead there is no ECG2 row; with 5-Lead the Monitor rows are ECG1, ECG2 and the pleth", () => {
    expect(rowsWith("monitor").map((row) => row.kind)).toEqual(["ecg1", "pleth", "co2"]);
    expect(rowsWith("monitor", { leadSet: "fiveLead" }).map((row) => row.kind)).toEqual([
      "ecg1",
      "ecg2",
      "pleth",
    ]);
  });

  it("D3-ECG-031 with Pads the lead label is Pads and the filter label is always Therapy, whatever the cable filter is", () => {
    const row = rowsWith("manual", { ecg1: "pads", filter: "diagnostic" }).at(0);
    expect(labelsOf(row)).toEqual(["Pads", "X 1", "Therapy", "Notch 50 Hz"]);
  });

  it("D3-ECG-030 the three filter labels: Monitor, Therapy and Diagnostic", () => {
    const filters = (["monitor", "therapy", "diagnostic"] as const).map(
      (filter) => rowsWith("monitor", { filter }).at(0)?.ecg?.filter,
    );
    expect(filters).toEqual(["Monitor", "Therapy", "Diagnostic"]);
  });

  it("D3-ECG-032 the filter changes only the label: the three filters give the same rows apart from the label, with the same gain, speed and trace", () => {
    const rows = (["monitor", "therapy", "diagnostic"] as const).map((filter) =>
      rowsWith("monitor", { filter }).at(0),
    );
    const withoutFilter = rows.map((row) => ({
      ...row,
      ecg: { ...row?.ecg, filter: undefined, notch: undefined },
    }));
    expect(withoutFilter[1]).toEqual(withoutFilter[0]);
    expect(withoutFilter[2]).toEqual(withoutFilter[0]);
    expect(rows.map((row) => row?.ecg?.filter)).toEqual(["Monitor", "Therapy", "Diagnostic"]);
  });

  it("D3-ECG-033 D3-SET-106 the notch label reads Notch 50 Hz or Notch 60 Hz after the notch frequency of the profile", () => {
    expect(rowsWith("monitor", {}, { notchHz: 60 }).at(0)?.ecg?.notch).toBe("Notch 60 Hz");
  });

  it("D3-ECG-034 with Diagnostic and the notch off the notch label is not shown; with the notch on it is", () => {
    expect(
      rowsWith("monitor", { filter: "diagnostic", notchOn: false }).at(0)?.ecg?.notch,
    ).toBeUndefined();
    expect(rowsWith("monitor", { filter: "diagnostic", notchOn: true }).at(0)?.ecg?.notch).toBe(
      "Notch 50 Hz",
    );
    expect(rowsWith("monitor", { filter: "monitor", notchOn: false }).at(0)?.ecg?.notch).toBe(
      "Notch 50 Hz",
    );
  });

  it("D3-ECG-020 D3-SCR-116 the label texts exist in Czech and Ukrainian", () => {
    expect(
      rowsWith("manual", { ecg1: "pads", filter: "diagnostic" }, { locale: "cs" }).at(0)?.ecg?.lead,
    ).toBe("Pads");
    expect(rowsWith("monitor", { filter: "diagnostic" }, { locale: "cs" }).at(0)?.ecg?.filter).toBe(
      "Diagnostický",
    );
    expect(rowsWith("monitor", { filter: "diagnostic" }, { locale: "uk" }).at(0)?.ecg?.filter).toBe(
      "Діагностичний",
    );
  });
});

describe("MonitorD3 ECG row gain, sweep and calibration bar", () => {
  it.each([
    ["x0.25", 13.125, "1mV"],
    ["x0.5", 26.25, "1mV"],
    ["x1", 52.5, "1mV"],
    ["x2", 105, "1mV"],
    ["x4", 210, "0.5mV"],
  ] as const)(
    "D3-ECG-021 D3-ECG-025 the gain %s is %f px per mV and its bar reads %s",
    (gain, pxPerMv, text) => {
      const row = rowsWith("monitor", { gain1: gain }).at(0);
      expect(row?.pxPerMv).toBe(pxPerMv);
      expect(row?.calibration?.text).toBe(text);
      expect(row?.calibration?.heightPx).toBe(gain === "x4" ? 105 : pxPerMv);
    },
  );

  it("D3-ECG-024 D3-ECG-025 OQ-2409 the gain Auto draws at the gain it picked: the bar and the px per mV follow it, the label stays Auto", () => {
    const row = rowsWith("monitor", { gain1: "auto" }, { auto1: { key: "k", factor: 2 } }).at(0);
    expect(row?.ecg?.gain).toBe("Auto");
    expect(row?.pxPerMv).toBe(105);
    expect(row?.calibration).toEqual({ heightPx: 105, text: "1mV" });
    expect(rowsWith("monitor", { gain1: "auto" }).at(0)?.pxPerMv).toBe(52.5);
  });

  it("D3-ECG-023 each row has its own gain: ECG2 is at X 4 while ECG1 is at X 1", () => {
    const rows = rowsWith("monitor", { leadSet: "fiveLead", gain2: "x4" });
    expect(rows.at(0)?.pxPerMv).toBe(52.5);
    expect(rows.at(1)?.pxPerMv).toBe(210);
  });

  it("D3-ECG-021 only the ECG rows have a px per mV", () => {
    expect(rowsWith("monitor").map((row) => row.pxPerMv)).toEqual([52.5, undefined, undefined]);
  });

  it.each([6.25, 12.5, 25, 50] as const)(
    "D3-ECG-026 the Sweep %f mm/s is the speed of the ECG rows, 5.25 px per mm: %f px/s",
    (sweep) => {
      const rows = rowsWith("monitor", { sweepMmPerS: sweep, leadSet: "fiveLead" });
      expect(rows.at(0)?.speedMmPerS).toBe(sweep);
      expect(rows.at(1)?.speedMmPerS).toBe(sweep);
      expect(rows.at(2)?.speedMmPerS).toBe(25);
    },
  );

  it("D3-ECG-026 the factory Sweep 25 mm/s is 131.25 px/s", () => {
    expect(rowsWith("monitor").at(0)?.speedMmPerS).toBe(25);
    expect(25 * 5.25).toBe(131.25);
  });
});

describe("MonitorD3 ECG row labels drawn", () => {
  it("D3-ECG-020 D3-ECG-025 the drawn labels and bar follow the rows: Pads, X 4 and 0.5mV", () => {
    const rows = rowsWith("manual", { ecg1: "pads", gain1: "x4" });
    const root = render(() => (
      <svg>
        <WaveformLabels rows={rows} colours={FULL} />
      </svg>
    )).container;
    expect(byTestId(root, "lead-label").textContent).toBe("Pads");
    expect(byTestId(root, "gain-label").textContent).toBe("X 4");
    expect(byTestId(root, "filter-label").textContent).toBe("Therapy");
    expect(allByTestId(root, "calibration-bar")).toHaveLength(1);
    expect(numberAttribute(byTestId(root, "calibration-bar"), "height")).toBe(105);
  });
});
