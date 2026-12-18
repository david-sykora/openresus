import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { PICTOGRAM_HEIGHT, PICTOGRAM_LEFT, PICTOGRAM_TOP, PICTOGRAM_WIDTH } from "./aed-layout.js";
import { CablePictogram, CprPictogram, PadsPictogram } from "./AedPictograms.js";
import { FULL, HIGH, allByTestId, byTestId } from "./screen.test-support.js";
import { extentOfDrawing } from "./svg-geometry.test-support.js";
import { SCREEN_THEME } from "./theme.js";
import { THERAPY_MODE_SLOT_RIGHT, WINDOW_EDGE_PX } from "./window-layout.js";

import type { PictogramProps } from "./AedPictograms.js";
import type { Component } from "solid-js";

afterEach(cleanup);

/** The three drawings of the AED by their ids. */
const DRAWINGS: readonly (readonly [string, Component<PictogramProps>])[] = [
  ["cable", CablePictogram],
  ["pads", PadsPictogram],
  ["cpr", CprPictogram],
];

/** The top of the therapy window with and without the auxiliary row (02 "Therapy window"). */
const WINDOW_TOPS = [163, 259] as const;

/** Renders a drawing in a window whose top is `top` in a palette. */
function renderDrawing(
  Drawing: Component<PictogramProps>,
  top: number,
  highContrast: boolean,
): HTMLElement {
  const colours = highContrast ? HIGH : FULL;
  const therapy = highContrast
    ? SCREEN_THEME.therapy.highContrast
    : SCREEN_THEME.therapy.fullColour;
  return render(() => (
    <svg>
      <Drawing top={top} colours={colours} therapy={therapy} />
    </svg>
  )).container;
}

describe("MonitorD3 AED pictograms", () => {
  it("D3-AED-013 the box of the drawings is 172 x 112 px at x 4..175, window top + 45..+156", () => {
    expect([PICTOGRAM_LEFT, PICTOGRAM_TOP, PICTOGRAM_WIDTH, PICTOGRAM_HEIGHT]).toEqual([
      4, 45, 172, 112,
    ]);
    expect(PICTOGRAM_LEFT + PICTOGRAM_WIDTH - 1).toBe(175);
    expect(PICTOGRAM_TOP + PICTOGRAM_HEIGHT - 1).toBe(156);
  });

  it.each(DRAWINGS)(
    "D3-AED-013 the %s drawing is placed at x 4, window top + 45 below the AED label, for both window tops",
    (id, Drawing) => {
      for (const top of WINDOW_TOPS) {
        const root = renderDrawing(Drawing, top, false);
        const group = byTestId(root, `pictogram-${id}`);
        expect(group.getAttribute("transform")).toBe(`translate(4 ${String(top + 45)})`);
        expect(group.getAttribute("data-width")).toBe("172");
        expect(group.getAttribute("data-height")).toBe("112");
        cleanup();
      }
    },
  );

  it("D3-AED-013 the box lies left of the prompt slot (x 199) and above the window edge, whatever the layout", () => {
    expect(PICTOGRAM_LEFT + PICTOGRAM_WIDTH - 1).toBeLessThanOrEqual(THERAPY_MODE_SLOT_RIGHT);
    expect(PICTOGRAM_TOP + PICTOGRAM_HEIGHT).toBeLessThanOrEqual(166 - WINDOW_EDGE_PX);
    expect(PICTOGRAM_LEFT).toBeGreaterThanOrEqual(0);
  });

  it.each(DRAWINGS)(
    "D3-AED-013 the extent of the %s drawing is at least 150 x 95 px and lies inside the box of 172 x 112 px",
    (id, Drawing) => {
      const extent = extentOfDrawing(
        byTestId(renderDrawing(Drawing, 163, false), `pictogram-${id}`),
      );
      expect(extent.width, `${id} width`).toBeGreaterThanOrEqual(150);
      expect(extent.height, `${id} height`).toBeGreaterThanOrEqual(95);
      expect(extent.left).toBeGreaterThanOrEqual(0);
      expect(extent.top).toBeGreaterThanOrEqual(0);
      expect(extent.right).toBeLessThanOrEqual(PICTOGRAM_WIDTH);
      expect(extent.bottom).toBeLessThanOrEqual(PICTOGRAM_HEIGHT);
    },
  );

  it.each(DRAWINGS)(
    "D3-AED-013 the %s drawing is line art: 2 px lines, built from rects, circles and paths, with no raster image",
    (id, Drawing) => {
      const group = byTestId(renderDrawing(Drawing, 0, false), `pictogram-${id}`);
      expect(group.getAttribute("stroke-width")).toBe("2");
      expect(group.querySelectorAll("[stroke-width]")).toHaveLength(0);
      expect(group.querySelectorAll("image, use, foreignObject")).toHaveLength(0);
      expect(group.querySelectorAll("rect, circle, path").length).toBeGreaterThanOrEqual(4);
    },
  );

  it.each(DRAWINGS)(
    "D3-AED-013 D3-SCR-087 the %s drawing uses the text colour of the palette for its lines and the colour of the pads tile for the pads, in both palettes",
    (id, Drawing) => {
      for (const [colours, therapy] of [
        [FULL, SCREEN_THEME.therapy.fullColour],
        [HIGH, SCREEN_THEME.therapy.highContrast],
      ] as const) {
        const root = renderDrawing(Drawing, 0, colours === HIGH);
        const group = byTestId(root, `pictogram-${id}`);
        const paints = [...group.querySelectorAll("*")].flatMap((element) => [
          element.getAttribute("stroke"),
          element.getAttribute("fill"),
        ]);
        expect(paints).toContain(colours.therapyText);
        expect(paints).toContain(therapy.padsTile);
        expect(allByTestId(group, "unknown")).toHaveLength(0);
      }
    },
  );

  it("D3-AED-013 the pads drawing has two dashed pad places and a package, the cable drawing two filled pads and a plug, the cpr drawing a patient and the pressing hands", () => {
    const pads = byTestId(renderDrawing(PadsPictogram, 0, false), "pictogram-pads");
    expect(pads.querySelectorAll("[stroke-dasharray] rect")).toHaveLength(2);
    cleanup();
    const cable = byTestId(renderDrawing(CablePictogram, 0, false), "pictogram-cable");
    const tile = SCREEN_THEME.therapy.fullColour.padsTile;
    expect(cable.querySelectorAll(`g[fill="${tile}"] rect`)).toHaveLength(2);
    expect(cable.querySelectorAll("[stroke-dasharray]")).toHaveLength(0);
    cleanup();
    const cpr = byTestId(renderDrawing(CprPictogram, 0, false), "pictogram-cpr");
    expect(cpr.querySelectorAll("circle")).toHaveLength(2);
  });
});
