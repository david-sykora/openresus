import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import {
  SECONDARY_AWRR_CAP_OFFSET,
  SECONDARY_DASH_HEIGHT,
  SECONDARY_DASH_PITCH,
  SECONDARY_DASH_WIDTH,
  SECONDARY_FI_CAP_OFFSET,
  SECONDARY_LABEL_RIGHT_OFFSET,
  SECONDARY_VALUE_X_OFFSET,
  VALUE_X_OFFSET,
  valueCentreOf,
} from "./block-layout.js";
import { NO_MEASURED, blockViewOf } from "./block-model.js";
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

import type { Co2BlockContent } from "../machine/measurement-selectors.js";
import type { BlockView } from "./block-model.js";
import type { Box } from "./layout.js";

afterEach(cleanup);

/** The advance of a digit and of the point of the face `value` in em (the bundled ExtraCondensed Bold). */
const DIGIT_EM = 0.461;
const POINT_EM = 0.255;
/** The depth of the descender of the `g` of `mmHg` below the baseline of the unit, in px. */
const UNIT_DESCENDER_PX = 4;
/** The advance of `awRR` and `Fi` in em of the face `message` (Condensed Medium: 0.473 + 0.681 + 2 x 0.523 and 0.435 + 0.236). */
const LABEL_EM: ReadonlyMap<string, number> = new Map([
  ["awRR", 2.2],
  ["Fi", 0.671],
]);

/** The CO2 block of a height with a content and a profile; x 535..799 from y 236. */
function view(
  height: number,
  content: Partial<Co2BlockContent> = {},
  profile: MonitorD3SetupProfile = monitorD3FactoryProfile,
  locale: "en" | "cs" | "uk" = "en",
): BlockView {
  return blockViewOf(
    { id: "co2Block", box: boxOf(535, 236, 799, 236 + height - 1) },
    profile,
    "adult",
    translator(locale),
    NO_ECG_BLOCK,
    { ...NO_MEASURED, co2: { ...NO_MEASURED.co2, ...content } },
  );
}

const KPA: MonitorD3SetupProfile = {
  ...monitorD3FactoryProfile,
  co2: { ...monitorD3FactoryProfile.co2, unit: "kPa" },
};

function renderBlock(block: BlockView): HTMLElement {
  return render(() => (
    <svg>
      <ParameterBlock view={block} colours={FULL} />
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

const HEIGHTS = [93, 95, 114, 150, 211] as const;

describe("MonitorD3 CO2 block", () => {
  it("D3-CO2-001 the EtCO2 is drawn large in the CO2 colour in valueL at block left + 44; the label CO2 and the unit mmHg are in the CO2 colour", () => {
    const root = renderBlock(view(93, { etco2: 38, awrr: 12, fi: 0 }));
    const text = byTestId(root, "block-value");
    expect(text.textContent).toBe("38");
    expect(text.getAttribute("data-type")).toBe("valueL");
    expect(text.getAttribute("fill")).toBe(FULL.co2);
    expect(numberAttribute(text, "x")).toBe(535 + VALUE_X_OFFSET);
    expect(byTestId(root, "block-label").textContent).toBe("CO2");
    expect(byTestId(root, "block-unit").textContent).toBe("mmHg");
  });

  it("D3-CO2-004 D3-CO2-012 in kPa the unit is kPa and EtCO2 and FiCO2 have one decimal: 38 mmHg is 5.1, 0 is 0.0; awRR stays an integer", () => {
    const root = renderBlock(view(93, { etco2: 38, awrr: 12, fi: 0 }, KPA));
    expect(byTestId(root, "block-unit").textContent).toBe("kPa");
    expect(byTestId(root, "block-value").textContent).toBe("5.1");
    const [awrr, fi] = allByTestId(root, "secondary-value");
    expect(awrr?.textContent).toBe("12");
    expect(fi?.textContent).toBe("0.0");
  });

  it("D3-CO2-004 in mmHg the values are integers", () => {
    const root = renderBlock(view(93, { etco2: 38, awrr: 12, fi: 3 }));
    expect(allByTestId(root, "secondary-value").map((value) => value.textContent)).toEqual([
      "12",
      "3",
    ]);
  });

  it("D3-SCR-123 D3-CO2-001 the awRR and Fi lines stand at the right: the labels blockLabel in the CO2 colour right-aligned at block left + 194 (x 729), the values valueS left-aligned at block left + 199 (x 734) on the label's baseline", () => {
    const root = renderBlock(view(93, { etco2: 38, awrr: 12, fi: 0 }));
    const labels = allByTestId(root, "secondary-label");
    expect(labels.map((label) => label.textContent)).toEqual(["awRR", "Fi"]);
    for (const label of labels) {
      expect(numberAttribute(label, "x")).toBe(535 + SECONDARY_LABEL_RIGHT_OFFSET);
      expect(numberAttribute(label, "x")).toBe(729);
      expect(label.getAttribute("text-anchor")).toBe("end");
      expect(label.getAttribute("data-type")).toBe("blockLabel");
      expect(label.getAttribute("fill")).toBe(FULL.co2);
    }
    const values = allByTestId(root, "secondary-value");
    values.forEach((value, index) => {
      expect(numberAttribute(value, "x")).toBe(535 + SECONDARY_VALUE_X_OFFSET);
      expect(numberAttribute(value, "x")).toBe(734);
      expect(value.getAttribute("data-type")).toBe("valueS");
      expect(value.getAttribute("text-anchor")).toBe("start");
      expect(value.getAttribute("fill")).toBe(FULL.co2);
      expect(numberAttribute(value, "y")).toBe(numberAttribute(nthOf(labels, index), "y"));
    });
  });

  it.each([93, 95, 114] as const)(
    "D3-SCR-123 D3-CO2-001 in a block of %i px the label cap tops are at block top + 41 (awRR) and + 71 (Fi)",
    (height) => {
      const block = view(height, { etco2: 38, awrr: 12, fi: 0 });
      expect(block.secondary.map((line) => line.capTop)).toEqual([236 + 41, 236 + 71]);
      expect(SECONDARY_AWRR_CAP_OFFSET).toBe(41);
      expect(SECONDARY_FI_CAP_OFFSET).toBe(71);
      const root = renderBlock(block);
      const labels = allByTestId(root, "secondary-label");
      expect(labels.map((label) => numberAttribute(label, "y") - 12)).toEqual([277, 307]);
    },
  );

  it("D3-SCR-123 the lines keep their offsets in the auxiliary row (block y 330..424: cap tops 371 and 401) and in the Pacer block (y 192..305: cap tops 233 and 263)", () => {
    for (const [top, bottom, caps] of [
      [330, 424, [371, 401]],
      [192, 305, [233, 263]],
    ] as const) {
      const block = blockViewOf(
        { id: "co2Block", box: boxOf(535, top, 799, bottom) },
        monitorD3FactoryProfile,
        "adult",
        translator(),
        NO_ECG_BLOCK,
        { ...NO_MEASURED, co2: { etco2: 38, awrr: 12, fi: 0 } },
      );
      expect(block.secondary.map((line) => line.capTop)).toEqual(caps);
    }
  });

  it.each(HEIGHTS)(
    "D3-SCR-123 D3-CO2-001 OQ-2423 in a block of %i px the lines overlap neither the main value (up to 13.3 kPa), the limits, the unit's descender nor the block edges",
    (height) => {
      const block = view(height, { etco2: 100, awrr: 60, fi: 100 }, KPA);
      const valueL = entryOf(TYPE_CLASSES, "valueL");
      // Ink of `13.3`: two advances, the point and the ink of the last `3` (0.424 em).
      const widestInk = (2 * DIGIT_EM + POINT_EM + 0.424) * drawnEmOf("valueL");
      const centre = valueCentreOf(block.box, "co2Block");
      const main: Box = {
        left: 535 + VALUE_X_OFFSET,
        top: centre - valueL.heightPx / 2,
        right: 535 + VALUE_X_OFFSET + widestInk,
        bottom: centre + valueL.heightPx / 2,
      };
      const limits: Box = { left: 535, top: centre - 17, right: 535 + 35, bottom: centre + 42 };
      const unit: Box = {
        left: block.unitX - 40,
        top: block.box.top + 8,
        right: block.unitX,
        bottom: block.box.top + 20 + UNIT_DESCENDER_PX,
      };
      const valueS = entryOf(TYPE_CLASSES, "valueS");
      for (const line of block.secondary) {
        const labelEm = (LABEL_EM.get(line.label) ?? Number.NaN) * drawnEmOf("blockLabel");
        const label: Box = {
          left: 535 + SECONDARY_LABEL_RIGHT_OFFSET - labelEm,
          top: line.capTop,
          right: 535 + SECONDARY_LABEL_RIGHT_OFFSET,
          bottom: line.capTop + 12,
        };
        const value: Box = {
          left: 535 + SECONDARY_VALUE_X_OFFSET,
          top: line.capTop + 12 - valueS.heightPx,
          right: 535 + SECONDARY_VALUE_X_OFFSET + (3 * DIGIT_EM + POINT_EM) * drawnEmOf("valueS"),
          bottom: line.capTop + 12,
        };
        for (const part of [label, value]) {
          for (const other of [main, limits, unit]) {
            expect(
              overlaps(part, other),
              `${String(height)} ${line.id} ${JSON.stringify(part)}`,
            ).toBe(false);
          }
          expect(part.top).toBeGreaterThan(block.box.top);
          expect(part.bottom).toBeLessThan(block.box.bottom - 2);
          expect(part.right).toBeLessThan(block.box.right);
        }
        expect(overlaps(label, value)).toBe(false);
        // The digits of the awRR value stay under the descender of the unit.
        expect(value.top - unit.bottom).toBeGreaterThanOrEqual(2);
      }
      expect(block.secondary[0]?.capTop).toBeLessThan(block.secondary[1]?.capTop ?? 0);
    },
  );

  it("D3-CO2-005 D3-SCR-123 without a value EtCO2, awRR and Fi show the no-value bars and dashes and no text: three dashes 11 x 4 px at a 15 px pitch from block left + 199 (x 734..774), centred on the cap centre of the label", () => {
    const root = renderBlock(view(93));
    expect(allByTestId(root, "block-value")).toHaveLength(0);
    expect(allByTestId(root, "no-value-bar")).toHaveLength(3);
    expect(allByTestId(root, "secondary-value")).toHaveLength(0);
    const dashes = allByTestId(root, "secondary-no-value-bar");
    expect(dashes).toHaveLength(6);
    expect([SECONDARY_DASH_WIDTH, SECONDARY_DASH_HEIGHT, SECONDARY_DASH_PITCH]).toEqual([
      11, 4, 15,
    ]);
    for (const [index, dash] of dashes.entries()) {
      const line = index < 3 ? 0 : 1;
      const capTop = 236 + (line === 0 ? 41 : 71);
      expect(numberAttribute(dash, "x")).toBe(734 + (index % 3) * 15);
      expect(numberAttribute(dash, "width")).toBe(11);
      expect(numberAttribute(dash, "height")).toBe(4);
      expect(numberAttribute(dash, "y") + 2).toBe(capTop + 6);
      expect(dash.getAttribute("fill")).toBe(FULL.co2);
    }
    expect(numberAttribute(nthOf(dashes, 2), "x") + 11 - 1).toBe(774);
  });

  it("D3-CO2-007 solid Show tests truthiness: the apnea display draws a 0 for EtCO2 and awRR, and a Fi of 0", () => {
    const root = renderBlock(view(93, { etco2: 0, awrr: 0, fi: 0 }));
    expect(byTestId(root, "block-value").textContent).toBe("0");
    expect(allByTestId(root, "secondary-value").map((value) => value.textContent)).toEqual([
      "0",
      "0",
    ]);
    expect(allByTestId(root, "no-value-bar")).toHaveLength(0);
    expect(allByTestId(root, "secondary-no-value-bar")).toHaveLength(0);
    cleanup();
    const kpa = renderBlock(view(93, { etco2: 0, awrr: 0, fi: 0 }, KPA));
    expect(byTestId(kpa, "block-value").textContent).toBe("0.0");
  });

  it("D3-CO2-004 an apnea display with a Fi that has no value keeps the lines apart: awRR 0 and no Fi value", () => {
    const root = renderBlock(view(93, { etco2: 0, awrr: 0, fi: undefined }));
    expect(allByTestId(root, "secondary-value")).toHaveLength(1);
    expect(allByTestId(root, "secondary-no-value-bar")).toHaveLength(3);
  });

  it("D3-CO2-001 D3-CO2-012 the limits of the block are in the unit in force: mmHg integers, kPa with one decimal", () => {
    expect(view(93).limits).toEqual({ high: "50", low: "25" });
    expect(view(93, {}, KPA).limits).toEqual({ high: "6.7", low: "3.3" });
  });

  it("D3-CO2-001 the other blocks have no secondary lines", () => {
    const block = blockViewOf(
      { id: "ecgBlock", box: boxOf(535, 47, 799, 139) },
      monitorD3FactoryProfile,
      "adult",
      translator(),
      NO_ECG_BLOCK,
      NO_MEASURED,
    );
    expect(block.secondary).toEqual([]);
    expect(block.barFill).toBeUndefined();
  });
});
