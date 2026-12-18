import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { VALUE_X_OFFSET, valueCentreOf } from "./block-layout.js";
import { NO_MEASURED, blockViewOf } from "./block-model.js";
import { boxOf } from "./layout.js";
import { ParameterBlock } from "./ParameterBlocks.js";
import {
  PERFUSION_LEFT,
  PERFUSION_PITCH,
  PERFUSION_SEGMENT_HEIGHT,
  PERFUSION_WIDTH,
  perfusionSegmentCountOf,
} from "./perfusion-meter.js";
import {
  FULL,
  HIGH,
  NO_ECG_BLOCK,
  allByTestId,
  byTestId,
  nthOf,
  numberAttribute,
  translator,
} from "./screen.test-support.js";
import { TYPE_CLASSES, drawnEmOf } from "./typography.js";

import type { Spo2BlockContent } from "../machine/measurement-selectors.js";
import type { BlockView } from "./block-model.js";
import type { Box } from "./layout.js";

afterEach(cleanup);

/** The SpO2 block and the PR block of a height with a content; x 535..688 and 690..799 from y 141. */
function view(
  id: "spo2Block" | "prBlock",
  height: number,
  spo2: Partial<Spo2BlockContent> = {},
  pr?: number,
  locale: "en" | "cs" | "uk" = "en",
): BlockView {
  const box =
    id === "spo2Block"
      ? boxOf(535, 141, 688, 141 + height - 1)
      : boxOf(690, 141, 799, 141 + height - 1);
  return blockViewOf(
    { id, box },
    monitorD3FactoryProfile,
    "adult",
    translator(locale),
    NO_ECG_BLOCK,
    { ...NO_MEASURED, spo2: { ...NO_MEASURED.spo2, ...spo2 }, pr: { value: pr } },
  );
}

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

const HEIGHTS = [93, 110, 150, 211] as const;

describe("MonitorD3 SpO2 block", () => {
  it("D3-SPO-001 the SpO2 value is drawn large in the SpO2 colour, an integer 0 to 100, left-aligned at block left + 44 in valueL", () => {
    for (const value of [0, 7, 97, 100]) {
      const root = renderBlock(view("spo2Block", 94, { value }));
      const text = byTestId(root, "block-value");
      expect(text.textContent).toBe(String(value));
      expect(text.getAttribute("data-type")).toBe("valueL");
      expect(text.getAttribute("fill")).toBe(FULL.spo2);
      expect(numberAttribute(text, "x")).toBe(535 + VALUE_X_OFFSET);
      expect(allByTestId(root, "no-value-bar")).toHaveLength(0);
      cleanup();
    }
  });

  it("D3-SPO-001 D3-SPO-005 no value draws the three bars in the SpO2 colour and no digits; the label SpO2 and the unit % stay", () => {
    const root = renderBlock(view("spo2Block", 94));
    expect(allByTestId(root, "no-value-bar")).toHaveLength(3);
    expect(allByTestId(root, "block-value")).toHaveLength(0);
    expect(byTestId(root, "block-label").textContent).toBe("SpO2");
    expect(byTestId(root, "block-unit").textContent).toBe("%");
    expect(byTestId(root, "block-unit").getAttribute("fill")).toBe(FULL.spo2);
  });

  it("D3-SPO-002 the PR block shows the PR in valueM in the SpO2 colour with the label PR and the unit bpm; no value draws the bars", () => {
    const root = renderBlock(view("prBlock", 94, {}, 72));
    const text = byTestId(root, "block-value");
    expect(text.textContent).toBe("72");
    expect(text.getAttribute("data-type")).toBe("valueM");
    expect(text.getAttribute("fill")).toBe(FULL.spo2);
    expect(byTestId(root, "block-label").textContent).toBe("PR");
    expect(byTestId(root, "block-unit").textContent).toBe("bpm");
    cleanup();
    expect(allByTestId(renderBlock(view("prBlock", 94)), "no-value-bar")).toHaveLength(3);
  });

  it("D3-SPO-002 the PR block has no perfusion meter and the SpO2 block alone has one", () => {
    expect(
      allByTestId(renderBlock(view("prBlock", 94, { barPercent: 10 }, 72)), "perfusion-bar"),
    ).toHaveLength(0);
    cleanup();
    expect(allByTestId(renderBlock(view("spo2Block", 94)), "perfusion-bar")).toHaveLength(1);
  });

  it("D3-SPO-001 the Czech and Ukrainian labels of the blocks are the parameter names", () => {
    for (const locale of ["cs", "uk"] as const) {
      const root = renderBlock(view("spo2Block", 94, { value: 97 }, undefined, locale));
      expect(byTestId(root, "block-label").textContent).toBe("SpO2");
      cleanup();
    }
  });

  /** The lit segments of the meter of a block, lowest first. */
  function segmentsOf(block: BlockView): readonly Element[] {
    return allByTestId(renderBlock(block), "perfusion-segment");
  }

  it.each([
    [94, 17],
    [95, 17],
    [114, 22],
  ] as const)(
    "D3-SCR-122 D3-SPO-011 in a block of %i px the meter has %i segments: 2 px high on a 4 px pitch, the lowest ending at block bottom - 3, the top one not above block top + 24",
    (height, count) => {
      const block = view("spo2Block", height, { value: 97, barPercent: 10 });
      expect(perfusionSegmentCountOf(block.box)).toBe(count);
      const segments = segmentsOf(block);
      expect(segments).toHaveLength(count);
      const lowest = nthOf(segments, 0);
      expect(numberAttribute(lowest, "y") + numberAttribute(lowest, "height") - 1).toBe(
        block.box.bottom - 3,
      );
      segments.forEach((segment, index) => {
        expect(numberAttribute(segment, "x")).toBe(PERFUSION_LEFT);
        expect(numberAttribute(segment, "width")).toBe(PERFUSION_WIDTH);
        expect(numberAttribute(segment, "height")).toBe(PERFUSION_SEGMENT_HEIGHT);
        expect(numberAttribute(segment, "y")).toBe(
          numberAttribute(lowest, "y") - index * PERFUSION_PITCH,
        );
        expect(segment.getAttribute("fill")).toBe(FULL.spo2);
      });
      const top = nthOf(segments, count - 1);
      expect(numberAttribute(top, "y")).toBeGreaterThanOrEqual(block.box.top + 24);
      // One more segment would stand above block top + 24.
      expect(numberAttribute(top, "y") - PERFUSION_PITCH).toBeLessThan(block.box.top + 24);
    },
  );

  it.each([
    [0, 0],
    [5, 9],
    [10, 17],
    [12, 17],
  ] as const)(
    "D3-SPO-011 D3-SCR-122 a perfusion index of %f percent lights %i of the 17 segments: round(N x fill), all at 10 percent and above, none at 0",
    (percent, lit) => {
      const block = view("spo2Block", 94, { value: 97, barPercent: percent });
      expect(segmentsOf(block)).toHaveLength(lit);
    },
  );

  it("D3-SPO-011 D3-SCR-122 the lit segments are the lowest ones: the lit count is round(N x fill) from the bottom, 1 of 17 at 0.06 and 16 of 22 at 0.7", () => {
    const small = view("spo2Block", 94, { value: 97, barPercent: 0.6 });
    expect(segmentsOf(small)).toHaveLength(1);
    cleanup();
    const tall = view("spo2Block", 114, { value: 97, barPercent: 7 });
    expect(segmentsOf(tall)).toHaveLength(Math.round(22 * 0.7));
  });

  it("D3-SPO-011 OQ-2485 perfusion-bar-fill is one element that exists only while a segment is lit; there is no outline and no track", () => {
    const lit = renderBlock(view("spo2Block", 94, { value: 97, barPercent: 5 }));
    expect(allByTestId(lit, "perfusion-bar-fill")).toHaveLength(1);
    expect(allByTestId(lit, "perfusion-bar-outline")).toHaveLength(0);
    expect(lit.querySelectorAll("[data-testid='perfusion-bar'] rect")).toHaveLength(9);
    cleanup();
    const empty = renderBlock(view("spo2Block", 94, { value: undefined, barPercent: 0 }));
    expect(allByTestId(empty, "perfusion-bar")).toHaveLength(1);
    expect(allByTestId(empty, "perfusion-bar-fill")).toHaveLength(0);
    expect(empty.querySelectorAll("[data-testid='perfusion-bar'] rect")).toHaveLength(0);
  });

  it("D3-SCR-122 in high contrast the segments are black and no track is drawn", () => {
    const block = view("spo2Block", 94, { value: 97, barPercent: 10 });
    const root = render(() => (
      <svg>
        <ParameterBlock view={block} colours={HIGH} />
      </svg>
    )).container;
    const fills = allByTestId(root, "perfusion-segment").map((segment) =>
      segment.getAttribute("fill"),
    );
    expect(new Set(fills)).toEqual(new Set(["#000000"]));
    expect(root.querySelectorAll("[data-testid='perfusion-bar'] rect")).toHaveLength(17);
  });

  it.each(HEIGHTS)(
    "D3-SPO-001 D3-SCR-122 OQ-2423 in a block of %i px the perfusion meter overlaps neither the unit, the widest value 100 (its ink), the limits nor the block edge",
    (height) => {
      const block = view("spo2Block", height, { value: 100, barPercent: 10 });
      const segments = segmentsOf(block);
      const meter: Box = {
        left: PERFUSION_LEFT,
        top: Math.min(...segments.map((segment) => numberAttribute(segment, "y"))),
        right: PERFUSION_LEFT + PERFUSION_WIDTH - 1,
        bottom: block.box.bottom - 3,
      };
      const centre = valueCentreOf(block.box, "spo2Block");
      const digits = entryOf(TYPE_CLASSES, "valueL").heightPx;
      // Two advances and the ink of the last `0`: the advance 0.461 em, the ink ends at 0.426 em.
      const em = drawnEmOf("valueL");
      const value: Box = {
        left: block.box.left + VALUE_X_OFFSET,
        top: centre - digits / 2,
        right: block.box.left + VALUE_X_OFFSET + (2 * 0.461 + 0.426) * em,
        bottom: centre + digits / 2,
      };
      const unit: Box = {
        left: block.unitX - 20,
        top: block.box.top + 8,
        right: block.unitX,
        bottom: block.box.top + 20,
      };
      const limits: Box = {
        left: block.box.left,
        top: centre - 17,
        right: block.box.left + 35,
        bottom: centre + 42,
      };
      for (const other of [value, unit, limits]) {
        expect(overlaps(meter, other), `${String(height)} ${JSON.stringify(other)}`).toBe(false);
      }
      expect(meter.right).toBeLessThan(block.box.right);
      expect(meter.top).toBeGreaterThan(block.box.top + 20);
      expect(meter.bottom).toBeLessThan(block.box.bottom);
      expect(meter.bottom - meter.top + 1).toBeGreaterThan(40);
    },
  );
});
