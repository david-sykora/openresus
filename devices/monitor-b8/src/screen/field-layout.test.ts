import { describe, expect, it } from "vitest";

import {
  BRACKET,
  BRACKET_CENTRE_ABOVE_MIDDLE_PX,
  BRACKET_NUMBER_CAP_TOP,
  BRACKET_NUMBER_GAP_PX,
  BRACKET_TICK,
  CAL_BAR,
  CAL_TEXT_ABOVE_BASELINE_PX,
  CAL_TEXT_GAP_PX,
  FIELD_LABEL,
  FIELD_SUB,
  PLETH_SCALE_SHARE_AT_1X,
  PLETH_SIZE_FACTOR,
  plethScaleOf,
} from "./field-layout.js";
import { readLeftBearings } from "./font-advances.test-support.js";
import { TYPE_CLASSES } from "./typography.js";

const FONT_DATA_URLS = import.meta.glob<string>("../../assets/fonts/NotoSans-CondensedBold.ttf", {
  query: "?inline",
  import: "default",
  eager: true,
});

/** The bundled face of the text classes as bytes. */
function textFaceBytes(): Uint8Array<ArrayBuffer> {
  const dataUrl = Object.values(FONT_DATA_URLS)[0] ?? "";
  return Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(",") + 1)), (character) =>
    character.charCodeAt(0),
  );
}

describe("MonitorB8 field layout", () => {
  it("B8-SCR-028 the label of a field is at +10 with its capitals at +15 and the second line at +10 with its capitals at +41", () => {
    expect(FIELD_LABEL).toEqual({ x: 10, capTop: 15 });
    expect(FIELD_SUB).toEqual({ x: 10, capTop: 41 });
  });

  it("B8-SCR-029 the bar is at +110..+119 and the text 1 mV stands 5 px right of it, 1 px above the baseline row of the trace", () => {
    expect(CAL_BAR).toEqual({ x: 110, width: 10 });
    expect(CAL_TEXT_GAP_PX).toBe(5);
    expect(CAL_TEXT_ABOVE_BASELINE_PX).toBe(1);
    // The capitals of the text (10 px) occupy the rows baseline - 11 .. baseline - 2.
    expect(CAL_TEXT_ABOVE_BASELINE_PX + 10).toBe(11);
  });

  it("B8-SCR-029 the left ink edge of the text 1 mV is at +127: the origin 5 px right of the bar plus the left bearing of the figure 1 in waveSub with proportional figures (bundled face) puts the outline at +125 and the first dense ink column at +127", () => {
    const bearings = readLeftBearings(textFaceBytes(), [[0x31, 0x31]], "pnum");
    const bearingPx = ((bearings.get(0x31) ?? Number.NaN) * TYPE_CLASSES.waveSub.emPx) / 1000;
    const origin = CAL_BAR.x + CAL_BAR.width + CAL_TEXT_GAP_PX;
    // The flag of the 1 is a thin tip: the first column that a threshold reads as ink is about 2 px
    // right of the edge of the outline (+127 on the baseline), so the outline starts at +125.
    const outlineEdge = origin + bearingPx;
    expect(Math.abs(outlineEdge - 125)).toBeLessThanOrEqual(0.5);
    expect(bearingPx).toBeGreaterThan(0);
  });

  it("B8-SCR-030 OQ-1426 the bracket is 3 px wide at +90, the ticks 6 x 2 px, the number's capitals at +5 and the top of the bracket 3 px below the number", () => {
    expect(BRACKET).toEqual({ x: 90, width: 3 });
    expect(BRACKET_TICK).toEqual({ length: 6, height: 2 });
    expect(BRACKET_NUMBER_CAP_TOP).toBe(5);
    expect(BRACKET_NUMBER_GAP_PX).toBe(3);
    expect(BRACKET_CENTRE_ABOVE_MIDDLE_PX).toBe(3);
    expect(PLETH_SCALE_SHARE_AT_1X).toBe(0.49);
    expect(PLETH_SIZE_FACTOR).toEqual({ "1x": 1, "2x": 2, "4x": 4, "8x": 8 });
  });

  it("B8-SCR-030 B8-SPO-006 the pleth field of 212 px at 1x has a bracket of 104 px on the rows +51..+154, centred on +103, the foot at +155 and a pulse of 104 px", () => {
    const scale = plethScaleOf(212, 1);
    expect(scale).toEqual({ pulsePx: 104, heightPx: 104, baselineY: 155 });
    // The bracket stands on rows baselineY - height .. baselineY - 1.
    expect(scale.baselineY - scale.heightPx).toBe(51);
    expect(scale.baselineY - 1).toBe(154);
    expect(scale.baselineY - scale.heightPx + Math.floor(scale.heightPx / 2)).toBe(
      Math.floor(212 / 2) - 3,
    );
  });

  it("B8-SCR-030 a field of 107 px gives a bracket of 53 px centred on the row floor(h / 2) - 3, as in a 1-unit field", () => {
    const scale = plethScaleOf(107, 1);
    expect(scale.heightPx).toBe(53);
    expect(scale.pulsePx).toBe(53);
    // Centre row 50, rows 24..76, foot at 77.
    expect(scale.baselineY).toBe(77);
    expect(scale.baselineY - scale.heightPx).toBe(24);
  });

  it("B8-SCR-030 B8-SPO-006 OQ-1426 at 2x, 4x and 8x the pulse is 208, 416 and 832 px and the bracket rises from the same foot, its top not above +18", () => {
    expect(plethScaleOf(212, 2)).toEqual({ pulsePx: 208, heightPx: 137, baselineY: 155 });
    expect(plethScaleOf(212, 4)).toEqual({ pulsePx: 416, heightPx: 137, baselineY: 155 });
    expect(plethScaleOf(212, 8)).toEqual({ pulsePx: 832, heightPx: 137, baselineY: 155 });
    // The top row of the bracket is 155 - 137 = 18: 3 px below the bottom of the number (+5 + 10 = +15).
    expect(155 - 137).toBe(BRACKET_NUMBER_CAP_TOP + 10 + BRACKET_NUMBER_GAP_PX);
  });

  it("B8-SCR-030 the rounding up is exact where the product is whole: 100 px is 49 px at 1x", () => {
    expect(plethScaleOf(100, 1).pulsePx).toBe(49);
    expect(plethScaleOf(100, 2).pulsePx).toBe(98);
  });
});
