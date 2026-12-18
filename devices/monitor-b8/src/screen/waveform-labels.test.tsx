import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { areaWithPanel } from "./field-layout.js";
import { SCREEN_THEME } from "./theme.js";
import { fieldsOf } from "./waveform-fields.js";
import { WaveformLabels } from "./WaveformLabels.js";

import type { FieldView } from "./waveform-fields.js";

afterEach(cleanup);

const i18n = createTranslator({ locale: "en", catalogues });

function renderLabels(
  settings: MonitorB8SetupProfile = monitorB8FactoryProfile,
  panelOpen = false,
  patch: (fields: readonly FieldView[]) => readonly FieldView[] = (fields) => fields,
): HTMLElement {
  const fields = patch(fieldsOf(settings, areaWithPanel(panelOpen), i18n));
  return render(() => (
    <svg>
      <WaveformLabels fields={fields} />
    </svg>
  )).container;
}

function field(root: HTMLElement, id: string): Element {
  const found = root.querySelector(`[data-testid='field-${id}']`);
  if (found === null) {
    throw new Error(`No field ${id}`);
  }
  return found;
}

function part(parent: Element, id: string): Element {
  const found = parent.querySelector(`[data-testid='${id}']`);
  if (found === null) {
    throw new Error(`No ${id}`);
  }
  return found;
}

describe("MonitorB8 waveform field labels", () => {
  it("B8-SCR-027 the four fields span the waveform area at the rows of the factory page and have no outline and no fill", () => {
    const root = renderLabels();
    const boxes = ["ecg1", "ecg2", "pleth", "co2"].map((id) => field(root, id));
    expect(
      boxes.map((box) => [
        box.getAttribute("x"),
        box.getAttribute("y"),
        box.getAttribute("width"),
        box.getAttribute("height"),
      ]),
    ).toEqual([
      ["0", "108", "959", "106"],
      ["0", "214", "959", "107"],
      ["0", "321", "959", "212"],
      ["0", "533", "959", "213"],
    ]);
    expect(root.querySelectorAll("[stroke]")).toHaveLength(0);
    const widest = Math.max(
      ...[...root.querySelectorAll("rect")].map((rect) => Number(rect.getAttribute("width"))),
    );
    expect(widest).toBeLessThanOrEqual(10);
  });

  it("B8-SCR-028 the label stands at +10 with its capitals at +15 in the type class waveLabel and the colour waveLabel; the second line at +10 with its capitals at +41 in waveSub and waveLabel", () => {
    const root = renderLabels();
    const label = part(field(root, "ecg1"), "field-label");
    expect(label.textContent).toBe("II");
    expect(label.getAttribute("x")).toBe("10");
    // The capitals start at +15 and are 13 px high.
    expect(label.getAttribute("y")).toBe("28");
    expect(label.getAttribute("fill")).toBe(SCREEN_THEME.waveLabel);
    const sub = part(field(root, "ecg1"), "field-sub");
    expect(sub.textContent).toBe("Monit. filter");
    expect(sub.getAttribute("x")).toBe("10");
    // The capitals start at +41 and are 10 px high.
    expect(sub.getAttribute("y")).toBe("51");
    expect(sub.getAttribute("fill")).toBe(SCREEN_THEME.waveLabel);
    expect(field(root, "ecg2").querySelector("[data-testid='field-sub']")).toBeNull();
  });

  it("B8-SCR-029 the ECG 1 mV bar is 10 px wide at +110..+119, 34 px high at the factory size and centred on the baseline of the trace; the text 1 mV stands on the baseline of the trace, 5 px right of the bar", () => {
    const root = renderLabels();
    const bar = field(root, "ecg1").querySelector("[data-testid='calibration-bar'] rect");
    expect([
      bar?.getAttribute("x"),
      bar?.getAttribute("width"),
      bar?.getAttribute("height"),
    ]).toEqual(["110", "10", "34"]);
    // Baseline 53 of the 106 px field: the bar covers rows 36..69, centred on the line.
    expect(bar?.getAttribute("y")).toBe("36");
    expect(bar?.getAttribute("fill")).toBe(SCREEN_THEME.calBar);
    const text = part(field(root, "ecg1"), "calibration-text");
    expect(text.textContent).toBe("1 mV");
    expect(text.getAttribute("x")).toBe("125");
    // The text stands on the trace: its baseline is 1 px above the baseline row 53, so its capitals
    // (10 px) occupy the rows 42..51.
    expect(text.getAttribute("y")).toBe("52");
    expect(text.getAttribute("fill")).toBe(SCREEN_THEME.calBar);
  });

  it.each([
    ["0.5x", "17"],
    ["1x", "34"],
    ["2x", "68"],
    ["4x", "136"],
  ] as const)(
    "B8-SCR-029 B8-ECG-012 at the ECG size %s the bar is %s px high, cut at the edges of its field",
    (size, height) => {
      const root = renderLabels({
        ...monitorB8FactoryProfile,
        ecg: { ...monitorB8FactoryProfile.ecg, size },
      });
      expect(
        field(root, "ecg2")
          .querySelector("[data-testid='calibration-bar'] rect")
          ?.getAttribute("height"),
      ).toBe(height);
      // The field is a nested svg, which cuts what does not fit in it.
      expect(field(root, "ecg2").tagName.toLowerCase()).toBe("svg");
    },
  );

  it.each(["0.5x", "1x", "2x", "4x"] as const)(
    "B8-SCR-029 OQ-1425 the text 1 mV stands on the trace baseline in every ECG size and is never cut: size %s",
    (size) => {
      const root = renderLabels({
        ...monitorB8FactoryProfile,
        ecg: { ...monitorB8FactoryProfile.ecg, size },
      });
      // Baseline 53 of the 106 px field: the text baseline is 52, its capitals start at 42 (inside the field).
      expect(part(field(root, "ecg1"), "calibration-text").getAttribute("y")).toBe("52");
      expect(part(field(root, "ecg2"), "calibration-text").getAttribute("y")).toBe("52");
    },
  );

  it("B8-SCR-030 OQ-1426 the pleth bracket is 3 px wide at +90..+92 over rows +51..+154 with three ticks pointing right, in waveLabel, and the size number with its capitals at +5 in waveSub", () => {
    const root = renderLabels();
    const bracket = part(field(root, "pleth"), "pleth-bracket");
    const [stem, ...ticks] = [...bracket.querySelectorAll("rect")];
    // The row is 212 px: the scale at 1x is 104 px; the foot is at 155, so the bracket covers rows 51..154.
    expect([
      stem?.getAttribute("x"),
      stem?.getAttribute("y"),
      stem?.getAttribute("width"),
      stem?.getAttribute("height"),
    ]).toEqual(["90", "51", "3", "104"]);
    expect(ticks).toHaveLength(3);
    expect(ticks.map((tick) => tick.getAttribute("x"))).toEqual(["93", "93", "93"]);
    expect(ticks.map((tick) => tick.getAttribute("y"))).toEqual(["51", "102", "153"]);
    expect(new Set([stem, ...ticks].map((rect) => rect?.getAttribute("fill")))).toEqual(
      new Set([SCREEN_THEME.waveLabel]),
    );
    const number = part(bracket, "pleth-scale-number");
    expect(number.textContent).toBe("1");
    expect(number.getAttribute("x")).toBe("90");
    // The capitals of the 10 px class start at +5.
    expect(number.getAttribute("y")).toBe("15");
  });

  it.each(["2x", "4x", "8x"] as const)(
    "B8-SCR-030 OQ-1426 at the size %s the bracket rises from the foot +155 and its top is not above +18, below the number",
    (size) => {
      const root = renderLabels({
        ...monitorB8FactoryProfile,
        spo2: { ...monitorB8FactoryProfile.spo2, size },
      });
      const stem = part(field(root, "pleth"), "pleth-bracket").querySelector("rect");
      expect([stem?.getAttribute("y"), stem?.getAttribute("height")]).toEqual(["18", "137"]);
      // The number stands at +5 whatever the size; its bottom row +14 is 3 px above the top of the bracket.
      expect(part(field(root, "pleth"), "pleth-scale-number").getAttribute("y")).toBe("15");
    },
  );

  it("B8-SCR-030 only the pleth field has a bracket, and no ECG field shows one", () => {
    const root = renderLabels();
    expect(root.querySelectorAll("[data-testid='pleth-bracket']")).toHaveLength(1);
    expect(
      field(root, "co2").querySelector(
        "[data-testid='pleth-bracket'], [data-testid='calibration-bar']",
      ),
    ).toBeNull();
  });

  it("B8-SCR-034 B8-MSG-007 a field message is centred in the field in the type class infoText and the colour waveLabel", () => {
    const root = renderLabels(monitorB8FactoryProfile, false, (fields) =>
      fields.map((view) => (view.id === "ecg1" ? { ...view, message: "Leads off" } : view)),
    );
    const message = part(field(root, "ecg1"), "field-message");
    expect(message.textContent).toBe("Leads off");
    expect(message.getAttribute("text-anchor")).toBe("middle");
    expect(message.getAttribute("x")).toBe("479.5");
    // The capitals of 12 px start in the middle of the 106 px field: 47, baseline 59.
    expect(message.getAttribute("y")).toBe("59");
    expect(message.getAttribute("fill")).toBe(SCREEN_THEME.waveLabel);
    expect(root.querySelectorAll("[data-testid='field-message']")).toHaveLength(1);
  });

  it("B8-SCR-035 no impedance-respiration text is drawn in the ECG field: the field holds its label, its second line and the bar only", () => {
    const texts = [...field(renderLabels(), "ecg1").querySelectorAll("text")].map(
      (text) => text.textContent,
    );
    expect(texts).toEqual(["II", "Monit. filter", "1 mV"]);
  });

  it("B8-SCR-036 a field takes no touch: no handler, no focusable element", () => {
    const root = renderLabels();
    expect(root.querySelector("[onclick], [onpointerdown], [tabindex], button, a")).toBeNull();
  });

  it("B8-SCR-033 labels and markers move with the left edge of the area: with a panel open the fields start at x 642 and keep their offsets", () => {
    const root = renderLabels(monitorB8FactoryProfile, true);
    expect(
      ["ecg1", "ecg2", "pleth", "co2"].map((id) => [
        field(root, id).getAttribute("x"),
        field(root, id).getAttribute("width"),
      ]),
    ).toEqual(new Array<readonly string[]>(4).fill(["642", "317"]));
    expect(part(field(root, "ecg1"), "field-label").getAttribute("x")).toBe("10");
    expect(part(field(root, "ecg1"), "field-sub").getAttribute("x")).toBe("10");
    expect(
      part(field(root, "ecg1"), "calibration-bar").querySelector("rect")?.getAttribute("x"),
    ).toBe("110");
    expect(
      part(field(root, "pleth"), "pleth-bracket").querySelector("rect")?.getAttribute("x"),
    ).toBe("90");
  });
});
