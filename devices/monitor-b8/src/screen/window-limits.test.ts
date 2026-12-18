import { describe, expect, it } from "vitest";

import { textWidthPx } from "./text-metrics.js";
import {
  BELL_GAP_PX,
  BELL_SIZE_PX,
  GLYPH_ARM_PX,
  GLYPH_SPACE_AFTER_PX,
  GLYPH_SPACE_BEFORE_PX,
  GLYPH_STROKE_PX,
  GLYPH_WIDTH_PX,
  LIMITS_CAP_TOP,
  LIMITS_RIGHT_INSET_PX,
  PREFIX_GAP_PX,
} from "./window-layout.js";
import { limitText, limitsLayoutOf, limitsRight, messageLayoutOf } from "./window-limits.js";

import type { LimitNumber } from "./value-format.js";
import type { WindowLimits } from "./windows.js";

const WIDTH = 317;
const TEMPERATURE_WIDTH = 315;
const NUMBER = (text: string): LimitNumber => ({ kind: "value", text });

describe("MonitorB8 window limits", () => {
  it("B8-SCR-039 the limits are at +6 and the high limit ends 8 px left of the window width: x +309 in a column window and +307 in the temperature window", () => {
    expect(LIMITS_CAP_TOP).toBe(6);
    expect(LIMITS_RIGHT_INSET_PX).toBe(8);
    expect(limitsRight(WIDTH)).toBe(309);
    expect(limitsRight(TEMPERATURE_WIDTH)).toBe(307);
  });

  it("B8-SCR-040 the limit separator is 8 px wide: strokes of 3, 2 and 3 px, each 2 px thick, with 1 px of space before it and 5 px after it", () => {
    expect([GLYPH_ARM_PX, GLYPH_STROKE_PX, GLYPH_WIDTH_PX]).toEqual([3, 2, 8]);
    expect([GLYPH_SPACE_BEFORE_PX, GLYPH_SPACE_AFTER_PX]).toEqual([1, 5]);
  });

  it("B8-SCR-041 the alarm-off symbol is 14 x 14 px and 6 px left of the limits", () => {
    expect([BELL_SIZE_PX, BELL_GAP_PX]).toEqual([14, 6]);
  });

  it("B8-SCR-039 B8-SCR-040 the limits are laid out from the right: the high limit, 5 px, the glyph on a whole pixel, 1 px, the low limit, the bell 6 px further left", () => {
    const limits: WindowLimits = { prefix: undefined, low: NUMBER("50"), high: NUMBER("150") };
    const layout = limitsLayoutOf(limits, "OFF", WIDTH);
    const highWidth = textWidthPx("150", "winLabel");
    const lowWidth = textWidthPx("50", "winLabel");
    expect(layout.highRight).toBe(309);
    expect(Number.isInteger(layout.glyphLeft)).toBe(true);
    // 5 px between the glyph and the high limit, to half a pixel because the glyph stands on a whole pixel.
    expect(Math.abs(309 - highWidth - 5 - (layout.glyphLeft + 8))).toBeLessThanOrEqual(0.5);
    expect(layout.lowRight).toBe(layout.glyphLeft - 1);
    expect(layout.prefixRight).toBeUndefined();
    expect(layout.bellLeft).toBeCloseTo(layout.lowRight - lowWidth - 6 - 14, 6);
  });

  it("B8-SCR-039 the limits of the temperature window end at +307", () => {
    const limits: WindowLimits = { prefix: undefined, low: NUMBER("35.0"), high: NUMBER("39.0") };
    const layout = limitsLayoutOf(limits, "OFF", TEMPERATURE_WIDTH);
    expect(layout.highRight).toBe(307);
    expect(layout.glyphLeft).toBe(Math.round(307 - textWidthPx("39.0", "winLabel") - 5 - 8));
  });

  it("B8-SCR-039 OFF is a word as wide as its letters: the glyph moves left with it", () => {
    const off: WindowLimits = { prefix: undefined, low: NUMBER("90"), high: { kind: "off" } };
    const numeric: WindowLimits = { prefix: undefined, low: NUMBER("90"), high: NUMBER("150") };
    expect(limitText({ kind: "off" }, "OFF")).toBe("OFF");
    expect(limitsLayoutOf(off, "OFF", WIDTH).glyphLeft).toBe(
      Math.round(309 - textWidthPx("OFF", "winLabel") - 13),
    );
    expect(limitsLayoutOf(off, "OFF", WIDTH).glyphLeft).not.toBe(
      limitsLayoutOf(numeric, "OFF", WIDTH).glyphLeft,
    );
  });

  it("B8-SCR-039 a sub-value prefix stands before the low limit and moves the alarm-off symbol further left", () => {
    const plain: WindowLimits = { prefix: undefined, low: NUMBER("80"), high: NUMBER("180") };
    const prefixed: WindowLimits = { ...plain, prefix: "SYS" };
    const withPrefix = limitsLayoutOf(prefixed, "OFF", WIDTH);
    const without = limitsLayoutOf(plain, "OFF", WIDTH);
    expect(withPrefix.prefixRight).toBeCloseTo(
      without.lowRight - textWidthPx("80", "winLabel") - PREFIX_GAP_PX,
      6,
    );
    expect(withPrefix.bellLeft).toBeCloseTo(
      (withPrefix.prefixRight ?? 0) - textWidthPx("SYS", "winLabel") - 6 - 14,
      6,
    );
    expect(withPrefix.bellLeft).toBeLessThan(without.bellLeft);
  });

  it("B8-SCR-043 a window message ends where the limits end, with the alarm-off symbol 6 px left of it", () => {
    const layout = messageLayoutOf("Probe off", WIDTH);
    expect(layout.right).toBe(309);
    expect(layout.bellLeft).toBeCloseTo(309 - textWidthPx("Probe off", "winLabel") - 6 - 14, 6);
    expect(messageLayoutOf("Probe off", TEMPERATURE_WIDTH).right).toBe(307);
  });
});
