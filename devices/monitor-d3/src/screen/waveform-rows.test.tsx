import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile, MonitorD3Mode } from "@openresus/protocol";

import { layoutOf } from "./mode-layout.js";
import {
  FULL,
  HIGH,
  allByTestId,
  byTestId,
  ecgRowsOf,
  numberAttribute,
  translator,
} from "./screen.test-support.js";
import { auxKindOf, calibrationOf, kindOfRow, monitorWavesOf, rowViewsOf } from "./wave-rows.js";
import { WaveformLabels } from "./WaveformLabels.js";

import type { MonitorPara } from "./mode-layout.js";
import type { PaletteColours } from "./palette.js";
import type { RowView } from "./wave-rows.js";

afterEach(cleanup);

/** What a test changes in the factory profile. */
interface ProfileChanges {
  readonly ecg?: Partial<MonitorD3SetupProfile["ecg"]>;
  readonly co2?: Partial<MonitorD3SetupProfile["co2"]>;
  readonly display?: Partial<MonitorD3SetupProfile["display"]>;
  readonly manual?: Partial<MonitorD3SetupProfile["manual"]>;
}

/** The factory profile with changes to a group. */
function profileWith(changes: ProfileChanges): MonitorD3SetupProfile {
  const base = monitorD3FactoryProfile;
  return {
    ...base,
    ecg: { ...base.ecg, ...changes.ecg },
    co2: { ...base.co2, ...changes.co2 },
    display: { ...base.display, ...changes.display },
    manual: { ...base.manual, ...changes.manual },
  };
}

/** The rows of a mode for a profile. */
function rowsFor(
  mode: MonitorD3Mode,
  profile: MonitorD3SetupProfile = monitorD3FactoryProfile,
  locale: "en" | "cs" | "uk" = "en",
): readonly RowView[] {
  const layout = layoutOf({
    mode,
    monitorPara: profile.manual.monitorPara,
    wave2: monitorWavesOf(profile).wave2,
    panelOpen: false,
  });
  return rowViewsOf(layout, profile, ecgRowsOf(profile), translator(locale), () => 0);
}

function renderLabels(rows: readonly RowView[], colours: PaletteColours = FULL): HTMLElement {
  return render(() => (
    <svg>
      <WaveformLabels rows={rows} colours={colours} />
    </svg>
  )).container;
}

/** A row group of the rendered labels by row id. */
function rowGroup(root: HTMLElement, id: string): Element {
  return byTestId(root, `row-${id}`);
}

/** A part of a row group by test id. */
function within(group: Element, testId: string): Element {
  return byTestId(group, testId);
}

describe("MonitorD3 waveform row contents", () => {
  it("D3-SCR-014 D3-ECG-240 the Monitor rows follow the lead set: 3-Lead wave 2 Pleth and wave 3 CO2, 5-Lead wave 2 ECG2 and wave 3 Pleth", () => {
    expect(rowsFor("monitor").map((row) => [row.id, row.kind])).toEqual([
      ["wave1", "ecg1"],
      ["wave2", "pleth"],
      ["wave3", "co2"],
    ]);
    const five = profileWith({ ecg: { leadSet: "fiveLead" } });
    expect(rowsFor("monitor", five).map((row) => [row.id, row.kind])).toEqual([
      ["wave1", "ecg1"],
      ["wave2", "ecg2"],
      ["wave3", "pleth"],
    ]);
    const swapped = profileWith({ display: { wave2ThreeLead: "co2", wave3ThreeLead: "pleth" } });
    expect(rowsFor("monitor", swapped).map((row) => row.kind)).toEqual(["ecg1", "co2", "pleth"]);
  });

  it("D3-SCR-016 the auxiliary row follows Monitor Para.: SpO2 the pleth, CO2 the capnogram, NIBP an empty row, Off none", () => {
    const kinds = (para: MonitorPara): readonly string[] =>
      rowsFor("manual", profileWith({ manual: { monitorPara: para } })).map((row) => row.kind);
    expect(kinds("spo2")).toEqual(["ecg1", "pleth"]);
    expect(kinds("co2")).toEqual(["ecg1", "co2"]);
    expect(kinds("nibp")).toEqual(["ecg1", "empty"]);
    expect(kinds("off")).toEqual(["ecg1"]);
    expect(auxKindOf("off")).toBe("empty");
  });

  it("D3-SCR-018 Pacer mode shows wave1 and wave2 as in Monitor mode", () => {
    expect(rowsFor("pacer").map((row) => [row.id, row.kind])).toEqual([
      ["wave1", "ecg1"],
      ["wave2", "pleth"],
    ]);
    expect(kindOfRow("wave1", monitorD3FactoryProfile)).toBe("ecg1");
  });

  it("D3-SCR-033 OQ-2413 the baseline of an ECG or pleth row is its vertical centre: y 104 in a row y 47..161, y 240 in a row y 176..305", () => {
    expect(rowsFor("manual", profileWith({ manual: { monitorPara: "co2" } }))[0]?.restLineY).toBe(
      104,
    );
    const monitor = rowsFor("monitor");
    expect(monitor.map((row) => row.restLineY)).toEqual([111, 240, 411]);
  });

  it("D3-SCR-020 the sweep speed of a row is the speed of its setting: ECG from ecg.sweepMmPerS, pleth from spo2.sweepMmPerS, CO2 from co2.sweepMmPerS", () => {
    expect(rowsFor("monitor").map((row) => row.speedMmPerS)).toEqual([25, 25, 6.25]);
  });
});

describe("MonitorD3 waveform labels", () => {
  it("D3-SCR-030 the label line of each row has its cap top 9 px below the row top, 8 px in the auxiliary row, in the colour of its waveform and the class waveLabel", () => {
    const monitor = renderLabels(rowsFor("monitor"));
    expect(within(rowGroup(monitor, "wave1"), "lead-label").getAttribute("y")).toBe("68");
    expect(within(rowGroup(monitor, "wave1"), "lead-label").getAttribute("fill")).toBe(FULL.ecg);
    expect(within(rowGroup(monitor, "wave2"), "row-name").getAttribute("y")).toBe("197");
    expect(within(rowGroup(monitor, "wave2"), "row-name").getAttribute("fill")).toBe(FULL.spo2);
    expect(within(rowGroup(monitor, "wave3"), "row-name").getAttribute("y")).toBe("327");
    expect(within(rowGroup(monitor, "wave3"), "row-name").getAttribute("fill")).toBe(FULL.co2);
    expect(within(rowGroup(monitor, "wave3"), "row-name").getAttribute("data-type")).toBe(
      "waveLabel",
    );
    cleanup();
    const aux = renderLabels(rowsFor("aed", profileWith({ manual: { monitorPara: "co2" } })));
    expect(within(rowGroup(aux, "auxWave"), "row-name").getAttribute("y")).toBe("350");
  });

  it("D3-SCR-031 D3-ECG-020 OQ-2413 the ECG row shows the lead centred in x 2..73, the gain centred in x 85..144, the filter centred in x 180..259 and the notch text left at x 305", () => {
    const root = renderLabels(rowsFor("monitor"));
    const group = rowGroup(root, "wave1");
    const lead = within(group, "lead-label");
    const gain = within(group, "gain-label");
    const filter = within(group, "filter-label");
    const notch = within(group, "notch-label");
    expect([lead.textContent, gain.textContent, filter.textContent, notch.textContent]).toEqual([
      "II",
      "X 1",
      "Therapy",
      "Notch 50 Hz",
    ]);
    expect([lead, gain, filter].map((element) => element.getAttribute("x"))).toEqual([
      "38",
      "115",
      "220",
    ]);
    expect([lead, gain, filter].map((element) => element.getAttribute("text-anchor"))).toEqual([
      "middle",
      "middle",
      "middle",
    ]);
    expect([notch.getAttribute("x"), notch.getAttribute("text-anchor")]).toEqual(["305", "start"]);
  });

  it("D3-SCR-031 an ECG2 row has only the lead and the gain; a pleth or CO2 row has its name left at x 8", () => {
    const five = profileWith({ ecg: { leadSet: "fiveLead" } });
    const root = renderLabels(rowsFor("monitor", five));
    const ecg2 = rowGroup(root, "wave2");
    expect(within(ecg2, "lead-label").textContent).toBe("V");
    expect(within(ecg2, "gain-label").textContent).toBe("X 1");
    expect(allByTestId(ecg2, "filter-label")).toHaveLength(0);
    expect(allByTestId(ecg2, "notch-label")).toHaveLength(0);
    cleanup();
    const monitor = renderLabels(rowsFor("monitor"));
    const names = ["wave2", "wave3"].map((id) => within(rowGroup(monitor, id), "row-name"));
    expect(
      names.map((name) => [
        name.textContent,
        name.getAttribute("x"),
        name.getAttribute("text-anchor"),
      ]),
    ).toEqual([
      ["Pleth", "8", "start"],
      ["CO2", "8", "start"],
    ]);
  });

  it.each([
    ["x0.25", 13.125, "1mV"],
    ["x0.5", 26.25, "1mV"],
    ["x1", 52.5, "1mV"],
    ["x2", 105, "1mV"],
    ["x4", 105, "0.5mV"],
  ] as const)(
    "D3-SCR-032 D3-ECG-025 the calibration bar at gain %s is 2 px wide at x 79..80 and %s px high, centred on the baseline y 111, with the label %s left at x 83 and its baseline at the bar's foot, in ecgDim",
    (gain, height, label) => {
      const rows = rowsFor("monitor", profileWith({ ecg: { gain } }));
      const root = renderLabels(rows);
      const bar = within(rowGroup(root, "wave1"), "calibration-bar");
      expect(numberAttribute(bar, "x")).toBe(79);
      expect(numberAttribute(bar, "width")).toBe(2);
      expect(numberAttribute(bar, "height")).toBe(height);
      expect(numberAttribute(bar, "y") + height / 2).toBe(111);
      expect(bar.getAttribute("fill")).toBe(FULL.ecgDim);
      const text = within(rowGroup(root, "wave1"), "calibration-label");
      expect(text.textContent).toBe(label);
      expect(text.getAttribute("x")).toBe("83");
      expect(numberAttribute(text, "y")).toBe(111 + height / 2);
      expect(text.getAttribute("fill")).toBe(FULL.ecgDim);
      expect(text.getAttribute("data-type")).toBe("waveLabel");
    },
  );

  it("D3-SCR-032 D3-ECG-024 D3-ECG-025 OQ-2409 the bar at Auto is drawn at the gain Auto picked: 105 px and 1mV at X 2, 105 px and 0.5mV at X 4", () => {
    expect(calibrationOf(1, translator())).toEqual({ heightPx: 52.5, text: "1mV" });
    expect(calibrationOf(2, translator())).toEqual({ heightPx: 105, text: "1mV" });
    expect(calibrationOf(4, translator())).toEqual({ heightPx: 105, text: "0.5mV" });
  });

  it("D3-SCR-032 the bar of the ECG row of the first lead is 52.5 px at X 1 in a row y 47..161 around the baseline y 104 (bar y 77.75..130.25)", () => {
    const root = renderLabels(rowsFor("manual", profileWith({ manual: { monitorPara: "co2" } })));
    const bar = within(rowGroup(root, "wave1"), "calibration-bar");
    expect([numberAttribute(bar, "y"), numberAttribute(bar, "height")]).toEqual([77.75, 52.5]);
  });

  it("D3-SCR-034 OQ-2408 the CO2 row of the monitor (y 306..424) draws two dotted lines, the scale top at row top + 16 (y 322) from x 38 and zero at row bottom - 13 (y 411) from x 12, both to x 524, 1 px high, 2 on and 2 off, in co2Dim; the number 50 hangs under its line (cap top 3 px below) and the 0 stands on its line (baseline 2 px above), both left at x 44", () => {
    const root = renderLabels(rowsFor("monitor"));
    const group = rowGroup(root, "wave3");
    const top = within(group, "co2-scale-top-line");
    const zero = within(group, "co2-scale-zero-line");
    expect([top, zero].map((line) => numberAttribute(line, "y1") - 0.5)).toEqual([322, 411]);
    expect([top, zero].map((line) => line.getAttribute("x1"))).toEqual(["38", "12"]);
    for (const line of [top, zero]) {
      expect(line.getAttribute("x2")).toBe("525");
      expect(line.getAttribute("stroke")).toBe(FULL.co2Dim);
      expect(line.getAttribute("stroke-width")).toBe("1");
      expect(line.getAttribute("stroke-dasharray")).toBe("2 2");
    }
    const numbers = [within(group, "co2-scale-top-number"), within(group, "co2-scale-zero-number")];
    expect(numbers.map((number) => number.textContent)).toEqual(["50", "0"]);
    expect(numbers.map((number) => number.getAttribute("x"))).toEqual(["44", "44"]);
    // Cap top of the 50 = line + 3 (baseline + 12 of the cap height); baseline of the 0 = line - 2.
    expect(numbers.map((number) => number.getAttribute("y"))).toEqual([
      String(322 + 3 + 12),
      "409",
    ]);
    expect(numbers.every((number) => number.getAttribute("fill") === FULL.co2Dim)).toBe(true);
  });

  it("D3-SCR-034 OQ-2408 in the auxiliary CO2 row y 330..424 the lines are at y 346 and 411 and the scale top is the scale in force", () => {
    const rows = rowsFor(
      "manual",
      profileWith({ manual: { monitorPara: "co2" }, co2: { scaleMmHg: 80 } }),
    );
    const group = rowGroup(renderLabels(rows), "auxWave");
    expect(numberAttribute(within(group, "co2-scale-top-line"), "y1") - 0.5).toBe(346);
    expect(numberAttribute(within(group, "co2-scale-zero-line"), "y1") - 0.5).toBe(411);
    expect(within(group, "co2-scale-top-number").textContent).toBe("80");
  });

  it("D3-SCR-034 OQ-2408 in the Pacer wave 2 row y 176..305 the lines are at y 192 and 292", () => {
    const rows = rowsFor(
      "pacer",
      profileWith({ display: { wave2ThreeLead: "co2", wave3ThreeLead: "pleth" } }),
    );
    const group = rowGroup(renderLabels(rows), "wave2");
    expect(numberAttribute(within(group, "co2-scale-top-line"), "y1") - 0.5).toBe(192);
    expect(numberAttribute(within(group, "co2-scale-zero-line"), "y1") - 0.5).toBe(292);
  });

  it("D3-SCR-034 D3-CO2-011 with the kPa unit the scale number is the kPa scale with one decimal: 7.0 at the factory scale, 10.0 at the largest", () => {
    const factory = rowsFor("monitor", profileWith({ co2: { unit: "kPa" } }));
    expect(
      within(rowGroup(renderLabels(factory), "wave3"), "co2-scale-top-number").textContent,
    ).toBe("7.0");
    cleanup();
    const large = rowsFor("monitor", profileWith({ co2: { unit: "kPa", scaleKpa: 10 } }));
    expect(within(rowGroup(renderLabels(large), "wave3"), "co2-scale-top-number").textContent).toBe(
      "10.0",
    );
  });

  it("D3-SCR-014 a row that the settings leave empty draws nothing, not even a label: an empty NIBP auxiliary row", () => {
    const rows = rowsFor("manual", profileWith({ manual: { monitorPara: "nibp" } }));
    expect(rows.map((row) => row.kind)).toEqual(["ecg1", "empty"]);
    const root = renderLabels(rows);
    expect(allByTestId(root, "row-auxWave")).toHaveLength(0);
    expect(allByTestId(root, "row-wave1")).toHaveLength(1);
  });

  it("D3-ECG-020 D3-ECG-033 the filter label follows ecg.bandwidth and the notch label ecg.notchHz: Monitor and Notch 60 Hz", () => {
    const rows = rowsFor("monitor", profileWith({ ecg: { bandwidth: "monitor", notchHz: 60 } }));
    const group = rowGroup(renderLabels(rows), "wave1");
    expect(within(group, "filter-label").textContent).toBe("Monitor");
    expect(within(group, "notch-label").textContent).toBe("Notch 60 Hz");
  });

  it.each(["cs", "uk"] as const)(
    "D3-SCR-116 the label texts exist in %s: every text comes from the catalogue",
    (locale) => {
      const group = rowGroup(
        renderLabels(rowsFor("monitor", monitorD3FactoryProfile, locale)),
        "wave1",
      );
      expect(within(group, "lead-label").textContent).toBe("II");
      expect(within(group, "notch-label").textContent).toBe("Notch 50 Hz");
      expect(within(group, "filter-label").textContent.length).toBeGreaterThan(0);
    },
  );

  it("D3-SCR-087 in high contrast the labels, the bar and the scale lines are black", () => {
    const root = renderLabels(rowsFor("monitor"), HIGH);
    const wave1 = rowGroup(root, "wave1");
    expect(within(wave1, "lead-label").getAttribute("fill")).toBe("#000000");
    expect(within(wave1, "calibration-bar").getAttribute("fill")).toBe("#000000");
    expect(within(rowGroup(root, "wave3"), "co2-scale-top-line").getAttribute("stroke")).toBe(
      "#000000",
    );
  });
});
