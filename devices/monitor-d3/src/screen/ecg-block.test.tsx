import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import {
  BLOCK_UNIT_RIGHT_INSET,
  HEART_X_OFFSET,
  HEART_Y_OFFSET,
  PVCS_LABEL_CAP_OFFSET,
  PVCS_LABEL_X_OFFSET,
  PVCS_VALUE_CENTRE_OFFSET,
  PVCS_VALUE_X_OFFSET,
  VALUE_X_OFFSET,
  valueCentreOf,
} from "./block-layout.js";
import { blockViewOf } from "./block-model.js";
import { boxOf } from "./layout.js";
import { ParameterBlock } from "./ParameterBlocks.js";
import {
  FULL,
  NO_ECG_BLOCK,
  allByTestId,
  byTestId,
  nthOf,
  numberAttribute,
  translator,
} from "./screen.test-support.js";
import { TYPE_CLASSES, drawnEmOf } from "./typography.js";

import type { EcgBlockContent } from "../machine/ecg-selectors.js";
import type { BlockView } from "./block-model.js";
import type { Box } from "./layout.js";

afterEach(cleanup);

/** The ECG block of a height with a content: x 535..799 from y 47. */
function ecgView(
  height: number,
  content: Partial<EcgBlockContent> = {},
  locale: "en" | "cs" | "uk" = "en",
): BlockView {
  return blockViewOf(
    { id: "ecgBlock", box: boxOf(535, 47, 799, 47 + height - 1) },
    monitorD3FactoryProfile,
    "adult",
    translator(locale),
    { ...NO_ECG_BLOCK, ...content },
  );
}

function renderBlock(view: BlockView): HTMLElement {
  return render(() => (
    <svg>
      <ParameterBlock view={view} colours={FULL} />
    </svg>
  )).container;
}

/** Whether two boxes (inclusive pixel edges) share a pixel. */
function overlaps(first: Box, second: Box): boolean {
  return (
    first.left <= second.right &&
    second.left <= first.right &&
    first.top <= second.bottom &&
    second.top <= first.bottom
  );
}

/** The advance of a digit of the face `value` in thousandths of the em (the bundled ExtraCondensed Bold: 461). */
const DIGIT_ADVANCE = 0.461;

describe("MonitorD3 ECG block: the HR", () => {
  it("D3-ECG-040 D3-SCR-041 the HR is drawn large in the ECG colour, left-aligned at block left + 44, its digits centred below the label line: valueL at 93 px, valueXL at 110 px and more", () => {
    for (const [height, typeClass] of [
      [93, "valueL"],
      [109, "valueL"],
      [110, "valueXL"],
      [211, "valueXL"],
    ] as const) {
      const root = renderBlock(ecgView(height, { hr: 72 }));
      const value = byTestId(root, "block-value");
      expect(value.textContent, String(height)).toBe("72");
      expect(value.getAttribute("data-type")).toBe(typeClass);
      expect(value.getAttribute("fill")).toBe(FULL.ecg);
      expect(numberAttribute(value, "x")).toBe(535 + VALUE_X_OFFSET);
      const box = boxOf(535, 47, 799, 47 + height - 1);
      expect(numberAttribute(value, "y")).toBe(
        valueCentreOf(box, "ecgBlock") + entryOf(TYPE_CLASSES, typeClass).heightPx / 2,
      );
      expect(allByTestId(root, "no-value-bar")).toHaveLength(0);
    }
  });

  it("D3-SCR-041 the HR of the Monitor ECG block (y 47..139, valueL) has its value area from block top + 10: its digits are centred at block top + 51, y 73..123, and the limits' caps stand at y 81 and 106", () => {
    const root = renderBlock(ecgView(93, { hr: 72 }));
    const value = byTestId(root, "block-value");
    const baseline = numberAttribute(value, "y");
    expect([baseline - 50, baseline]).toEqual([73, 123]);
    expect(baseline - 25).toBe(47 + 51);
    expect(numberAttribute(byTestId(root, "limit-high"), "y") - 12).toBe(81);
    expect(numberAttribute(byTestId(root, "limit-low"), "y") - 12).toBe(106);
  });

  it("D3-SCR-041 D3-SCR-042 D3-SCR-043 the bars and the alarm-off mark of the Monitor ECG block follow its centre 98: bars centred at y 101, mark centred at y 98", () => {
    const withBars = renderBlock(ecgView(93));
    const bar = nthOf(allByTestId(withBars, "no-value-bar"), 0);
    expect(numberAttribute(bar, "y") + numberAttribute(bar, "height") / 2).toBeCloseTo(98 + 3, 6);
    cleanup();
    const view = ecgView(93);
    const mark = byTestId(
      renderBlock({ ...view, alarmOff: true, limits: undefined }),
      "alarm-off-mark",
    );
    expect(mark.getAttribute("transform")).toBe(
      `translate(${String(535 + 24 - 9)} ${String(98 - 9)})`,
    );
  });

  it("D3-SCR-041 the therapy ECG blocks (115, 144 and 211 px, valueXL) keep the value area from block top + 20 and their centres", () => {
    for (const [height, centre] of [
      [115, Math.floor((47 + 20 + 162) / 2)],
      [144, Math.floor((47 + 20 + 191) / 2)],
      [211, Math.floor((47 + 20 + 258) / 2)],
    ] as const) {
      const baseline = numberAttribute(
        byTestId(renderBlock(ecgView(height, { hr: 72 })), "block-value"),
        "y",
      );
      expect(baseline - 35, String(height)).toBe(centre);
      cleanup();
    }
  });

  it("D3-ECG-043 D3-SCR-042 no value draws the three bars and no digits", () => {
    const root = renderBlock(ecgView(93, { hr: undefined }));
    expect(allByTestId(root, "no-value-bar")).toHaveLength(3);
    expect(allByTestId(root, "block-value")).toHaveLength(0);
  });

  it("D3-ECG-045 D3-SCR-045 the heart is drawn at block left + 164, block top + 24 while the channel says so, and not otherwise", () => {
    const root = renderBlock(ecgView(93, { heart: true }));
    expect(byTestId(root, "heart").getAttribute("transform")).toBe("translate(699 71)");
    cleanup();
    expect(allByTestId(renderBlock(ecgView(93, { heart: false })), "heart")).toHaveLength(0);
  });

  it("D3-ECG-040 the other blocks never show the HR, the heart or the PVCs line", () => {
    const view = blockViewOf(
      { id: "spo2Block", box: boxOf(535, 140, 688, 233) },
      monitorD3FactoryProfile,
      "adult",
      translator(),
      { hr: 80, heart: true, pvcs: { value: 0 } },
    );
    expect(view).toMatchObject({ value: undefined, heart: false, pvcs: undefined });
  });
});

describe("MonitorD3 ECG block: the PVCs line", () => {
  it("D3-ECG-040 D3-ECG-091 the line PVCs shows only while Arrhythmia is on", () => {
    expect(allByTestId(renderBlock(ecgView(93)), "pvcs")).toHaveLength(0);
    cleanup();
    expect(allByTestId(renderBlock(ecgView(93, { pvcs: { value: 0 } })), "pvcs")).toHaveLength(1);
  });

  it("D3-ECG-046 Solid Show a PVCs value of 0 is drawn: the text 0 is in the block", () => {
    const root = renderBlock(ecgView(93, { pvcs: { value: 0 } }));
    expect(byTestId(root, "pvcs-value").textContent).toBe("0");
    expect(byTestId(root, "pvcs-label").textContent).toBe("PVCs");
  });

  it("D3-ECG-046 D3-SCR-042 a PVCs line with no value (Pads, an invalid cable lead) draws the three bars in place of the value", () => {
    const root = renderBlock(ecgView(93, { pvcs: { value: undefined } }));
    expect(allByTestId(root, "pvcs-no-value-bar")).toHaveLength(3);
    expect(allByTestId(root, "pvcs-value")).toHaveLength(0);
  });

  it("D3-SCR-124 D3-ECG-040 OQ-2423 the PVCs line stands at the right under the heart: the label blockLabel in the ECG colour at block left + 193 with its cap top at block top + 59 (x 728, cap 106), the value valueXS at block left + 213 with its digits centred at block top + 81 (x 748, y 128)", () => {
    const root = renderBlock(ecgView(93, { pvcs: { value: 0 } }));
    const label = byTestId(root, "pvcs-label");
    const value = byTestId(root, "pvcs-value");
    expect(numberAttribute(label, "x")).toBe(535 + PVCS_LABEL_X_OFFSET);
    expect(numberAttribute(label, "x")).toBe(728);
    expect(numberAttribute(label, "y") - 12).toBe(47 + PVCS_LABEL_CAP_OFFSET);
    expect(numberAttribute(label, "y") - 12).toBe(106);
    expect(label.getAttribute("data-type")).toBe("blockLabel");
    expect(label.getAttribute("fill")).toBe(FULL.ecg);
    expect(numberAttribute(value, "x")).toBe(535 + PVCS_VALUE_X_OFFSET);
    expect(numberAttribute(value, "x")).toBe(748);
    expect(value.getAttribute("text-anchor")).toBe("start");
    expect(value.getAttribute("data-type")).toBe("valueXS");
    expect(value.getAttribute("fill")).toBe(FULL.ecg);
    expect(numberAttribute(value, "y") - 8).toBe(47 + PVCS_VALUE_CENTRE_OFFSET);
    expect(numberAttribute(value, "y") - 8).toBe(128);
  });

  it("D3-SCR-124 D3-SCR-042 without a value the PVCs line draws the bars of valueXS from block left + 213: 6.56 x 2.24 px with gaps of 0.96 px, in the ECG colour, centred 3 px below the digit centre", () => {
    const root = renderBlock(ecgView(93, { pvcs: { value: undefined } }));
    const bars = allByTestId(root, "pvcs-no-value-bar");
    expect(bars).toHaveLength(3);
    const first = nthOf(bars, 0);
    expect(numberAttribute(first, "x")).toBe(748);
    expect(numberAttribute(first, "width")).toBeCloseTo(6.56, 6);
    expect(numberAttribute(first, "height")).toBeCloseTo(2.24, 6);
    expect(numberAttribute(first, "y") + numberAttribute(first, "height") / 2).toBeCloseTo(
      128 + 3,
      6,
    );
    expect(bars.every((bar) => bar.getAttribute("fill") === FULL.ecg)).toBe(true);
    const last = nthOf(bars, 2);
    // 748 + 3 x 6.56 + 2 x 0.96: the bars end at x 769.6, right of the label's left edge and left of the unit.
    expect(numberAttribute(last, "x") + numberAttribute(last, "width")).toBeCloseTo(769.6, 6);
  });

  it("D3-SCR-124 D3-ECG-040 OQ-2423 the PVCs line overlaps nothing in any block height of the layouts, 93 to 211 px: the widest HR (three digits of the class), the heart, the unit and the limits; the value digits end inside the block", () => {
    for (let height = 93; height <= 211; height += 1) {
      const view = ecgView(height, { pvcs: { value: 0 } });
      const box = boxOf(535, 47, 799, 47 + height - 1);
      const typeClass = view.valueClass ?? "valueL";
      const spec = entryOf(TYPE_CLASSES, typeClass);
      const centre = valueCentreOf(box, "ecgBlock");
      const mainLeft = 535 + VALUE_X_OFFSET;
      const main = boxOf(
        mainLeft,
        centre - spec.heightPx / 2,
        mainLeft + 3 * DIGIT_ADVANCE * drawnEmOf(typeClass),
        centre + spec.heightPx / 2,
      );
      const heart = boxOf(
        535 + HEART_X_OFFSET,
        47 + HEART_Y_OFFSET,
        535 + HEART_X_OFFSET + 23,
        47 + HEART_Y_OFFSET + 18,
      );
      const unit = boxOf(
        799 - BLOCK_UNIT_RIGHT_INSET - 36,
        47 + 8,
        799 - BLOCK_UNIT_RIGHT_INSET,
        47 + 20,
      );
      const labelTop = 47 + PVCS_LABEL_CAP_OFFSET;
      const label = boxOf(
        535 + PVCS_LABEL_X_OFFSET,
        labelTop,
        535 + PVCS_LABEL_X_OFFSET + 32.5,
        labelTop + 12,
      );
      const valueTop = 47 + PVCS_VALUE_CENTRE_OFFSET - 8;
      const valueBox = boxOf(
        535 + PVCS_VALUE_X_OFFSET,
        valueTop,
        535 + PVCS_VALUE_X_OFFSET + 3 * DIGIT_ADVANCE * drawnEmOf("valueXS"),
        valueTop + 15,
      );
      for (const other of [main, heart, unit]) {
        expect(overlaps(label, other), `label ${String(height)}`).toBe(false);
        expect(overlaps(valueBox, other), `value ${String(height)}`).toBe(false);
      }
      // The value stands under its label, in the block.
      expect(valueBox.top, String(height)).toBeGreaterThan(label.bottom);
      expect(valueBox.bottom, String(height)).toBeLessThan(box.bottom);
      expect(valueBox.right, String(height)).toBeLessThan(799 - BLOCK_UNIT_RIGHT_INSET);
    }
  });

  it("D3-ECG-040 the label of the PVCs line is in the catalogue in Czech and Ukrainian", () => {
    expect(
      byTestId(renderBlock(ecgView(93, { pvcs: { value: 0 } }, "cs")), "pvcs-label").textContent,
    ).toBe("PVC");
    cleanup();
    expect(
      byTestId(renderBlock(ecgView(93, { pvcs: { value: 0 } }, "uk")), "pvcs-label").textContent,
    ).toBe("ШЕ");
  });
});
