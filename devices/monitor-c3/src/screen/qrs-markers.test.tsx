import { render, cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { freshChannels } from "../monitoring/fixtures.test-support.js";
import { sweepConfigOf } from "./curve-sweep.js";
import { curveViewsOf } from "./curve-view.js";
import { fieldRect } from "./geometry.js";
import { QrsMarkers } from "./QrsMarkers.js";

import type { QrsMarkersProps } from "./QrsMarkers.js";

afterEach(cleanup);

const NO_PATIENT = (): undefined => undefined;

function sweepOf(speedMmPerS: number, originMs: number): QrsMarkersProps["sweep"] {
  const view = curveViewsOf("monitoring", freshChannels()).at(0);
  if (view === undefined) {
    throw new Error("No curve");
  }
  return sweepConfigOf(
    { ...view, speedMmPerS, originMs },
    fieldRect("curve1"),
    "inverted",
    NO_PATIENT,
  );
}

const BASE: QrsMarkersProps = {
  rect: fieldRect("curve1"),
  colour: "#7BFF7B",
  marks: [1000],
  sweep: sweepOf(25, 0),
  nowMs: 1100,
};

function markerXs(props: QrsMarkersProps): readonly number[] {
  const view = render(() => (
    <svg>
      <QrsMarkers {...props} />
    </svg>
  ));
  return [...view.container.querySelectorAll("[data-testid='qrs-marker']")].map((marker) => {
    const xs = (marker.getAttribute("points") ?? "")
      .split(" ")
      .map((pair) => Number(pair.split(",")[0]));
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  });
}

describe("QRS markers on the sweep", () => {
  it("C3-ECG-008 OQ-539 centres the marker on the x of its QRS: the trace area starts at x 31 and moves at 93.6 px/s at 25 mm/s", () => {
    const [x] = markerXs(BASE);
    expect(x).toBe(Math.floor(31 + 93.6) + 0.5);
  });

  it("C3-ECG-008 OQ-539 follows the sweep speed: the same time stands at half the x at 12.5 mm/s", () => {
    const [slow] = markerXs({ ...BASE, sweep: sweepOf(12.5, 0) });
    expect(slow).toBe(Math.floor(31 + 46.8) + 0.5);
  });

  it("C3-ECG-008 OQ-539 wraps to the left edge on the next sweep", () => {
    const [x] = markerXs({ ...BASE, marks: [6600], nowMs: 6700 });
    expect(x).toBeLessThan(31 + 20);
    expect(x).toBeGreaterThan(31);
  });

  it("C3-ECG-008 OQ-539 draws a marker from its QRS and erases it when the erase gap of the next sweep arrives, about 6.3 s later at 25 mm/s", () => {
    expect(markerXs({ ...BASE, nowMs: 1000 })).toHaveLength(1);
    expect(markerXs({ ...BASE, nowMs: 1000 + 6200 })).toHaveLength(1);
    expect(markerXs({ ...BASE, nowMs: 1000 + 6400 })).toHaveLength(0);
  });

  it("C3-ECG-008 OQ-539 draws no marker for a QRS of the future or of before the trace started", () => {
    expect(markerXs({ ...BASE, nowMs: 900 })).toHaveLength(0);
    expect(markerXs({ ...BASE, sweep: sweepOf(25, 2000), nowMs: 2500 })).toHaveLength(0);
  });
});
