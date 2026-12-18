import { describe, expect, it } from "vitest";

import { PixelSurface } from "./pixel-surface.test-support.js";
import { SweepError } from "./sweep-error.js";
import {
  TEST_FACTORS,
  UNIT_FACTORS,
  createTestConfig,
  flatSampler,
  markerSourceOf,
} from "./sweep-fixtures.test-support.js";
import { createSweepPainter } from "./sweep-painter.js";

const ORIGIN = 1000;

/** A software canvas that counts the fills it is given. */
class CountingSurface extends PixelSurface {
  fills = 0;

  override fill(): void {
    this.fills += 1;
    super.fill();
  }
}

function createCanvas(): HTMLCanvasElement {
  return document.createElement("canvas");
}

describe("sweep painter", () => {
  it("sizes the backing store from the factors before drawing", () => {
    const canvas = createCanvas();
    const painter = createSweepPainter(canvas, new PixelSurface(300, 90));
    painter.paint({ config: createTestConfig(), factors: TEST_FACTORS, nowMs: ORIGIN });
    expect(canvas.width).toBe(300);
    expect(canvas.height).toBe(90);
  });

  it("starts the sweep over after the backing store is recreated, because that clears the canvas", () => {
    const config = createTestConfig();
    const doubled = { ...UNIT_FACTORS, devicePixelRatio: 2 };
    const surface = new PixelSurface(400, 120);
    const painter = createSweepPainter(createCanvas(), surface);
    painter.paint({ config, factors: UNIT_FACTORS, nowMs: ORIGIN + 2000 });
    painter.paint({ config, factors: doubled, nowMs: ORIGIN + 2004 });
    // A painter that never drew before leaves the picture a full redraw leaves.
    const fresh = new PixelSurface(400, 120);
    createSweepPainter(createCanvas(), fresh).paint({
      config,
      factors: doubled,
      nowMs: ORIGIN + 2004,
    });
    expect(surface.rows()).toEqual(fresh.rows());
    expect(surface.count()).toBeGreaterThan(300);
  });

  it("draws only the new part when nothing but the time changed", () => {
    const canvas = createCanvas();
    const surface = new PixelSurface(200, 60);
    const painter = createSweepPainter(canvas, surface);
    const config = createTestConfig();
    painter.paint({ config, factors: UNIT_FACTORS, nowMs: ORIGIN + 2000 });
    const before = surface.count();
    painter.paint({ config, factors: UNIT_FACTORS, nowMs: ORIGIN + 2000 });
    expect(surface.count()).toBe(before);
  });

  it("rejects a factor that is not positive", () => {
    const painter = createSweepPainter(createCanvas(), new PixelSurface(10, 10));
    expect(() => {
      painter.paint({
        config: createTestConfig(),
        factors: { ...UNIT_FACTORS, stageScale: 0 },
        nowMs: ORIGIN,
      });
    }).toThrow(SweepError);
  });

  it("paints a marker once, in the first frame after its delay, and keeps it on the canvas", () => {
    const marker = {
      atMs: ORIGIN + 2000,
      glyph: { kind: "bar", widthPx: 8, heightPx: 3 },
      colour: "#00ff00",
    } as const;
    const config = createTestConfig({ sample: flatSampler, markers: markerSourceOf([marker]) });
    const surface = new CountingSurface(200, 60);
    const painter = createSweepPainter(createCanvas(), surface);
    for (const nowMs of [ORIGIN, ORIGIN + 1990, ORIGIN + 2200, ORIGIN + 2250, ORIGIN + 2300]) {
      painter.paint({ config, factors: UNIT_FACTORS, nowMs });
    }
    expect(surface.fills).toBe(1);
    // The 8 px bar is centred on x = 110 (column 100) and on the trace (rows 29..31).
    expect(surface.rows()[31]?.slice(95, 105)).toBe(".########.");
  });

  it("draws the markers again after a new config object, to the same pixels", () => {
    const marker = {
      atMs: ORIGIN + 2000,
      glyph: { kind: "triangleDown", widthPx: 6, heightPx: 4, offsetAboveTracePx: 2 },
      colour: "#00ff00",
    } as const;
    const markers = markerSourceOf([marker]);
    const surface = new CountingSurface(200, 60);
    const painter = createSweepPainter(createCanvas(), surface);
    const first = createTestConfig({ sample: flatSampler, markers });
    painter.paint({ config: first, factors: UNIT_FACTORS, nowMs: ORIGIN + 2500 });
    const before = surface.rows();
    painter.paint({ config: { ...first }, factors: UNIT_FACTORS, nowMs: ORIGIN + 2500 });
    expect(surface.rows()).toEqual(before);
    expect(surface.fills).toBe(2);
  });
});
