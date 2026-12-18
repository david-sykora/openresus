import { cleanup, render } from "@solidjs/testing-library";
import { createComponent, createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { PatientSnapshot } from "@openresus/protocol";

import { snapshotOf } from "../../machine/harness.test-support.js";
import { detectFrom, qrs } from "../../machine/sync-rig.test-support.js";
import { tap } from "../../machine/therapy-rig.test-support.js";
import { monitoredMachine } from "../../monitoring/rig.test-support.js";
import { fixtureOf, rhythmOfFixture } from "../../therapy/rhythms.test-support.js";
import { profileWithChannels } from "../monitoring.test-support.js";
import { SINUS_RHYTHM, patientWith } from "../patient.test-support.js";
import { SENSE_TRIANGLE } from "./channel-geometry.js";
import { ChannelLayer } from "./ChannelLayer.js";
import {
  canvasAtTop,
  installRecordingCanvas,
  restoreCanvas,
} from "./recording-canvas.test-support.js";
import { createSenseMarkerSource } from "./sync-markers.js";

import type { Harness } from "../../machine/harness.test-support.js";
import type { MachineSnapshot } from "../../machine/index.js";
import type { PatientOverrides } from "../patient.test-support.js";
import type { RecordedCanvas, RecordedFill } from "./recording-canvas.test-support.js";

/** A frame trigger the test fires by hand. */
class ManualScheduler implements FrameScheduler {
  private readonly callbacks = new Map<number, () => void>();
  private next = 1;

  request(callback: () => void): number {
    this.callbacks.set(this.next, callback);
    this.next += 1;
    return this.next - 1;
  }

  cancel(handle: number): void {
    this.callbacks.delete(handle);
  }

  fire(): void {
    const pending = [...this.callbacks.values()];
    this.callbacks.clear();
    for (const callback of pending) {
      callback();
    }
  }
}

const CHANNEL_1 = 17;
const CHANNEL_2 = 165;
/** The trace colour of channel 1 in full colour (L15-SCR-110). */
const ECG_GREEN = "#74C62C";
/** Time between two frames of the test, in milliseconds. */
const FRAME_MS = 100;
let canvases: readonly RecordedCanvas[] = [];

beforeEach(() => {
  canvases = installRecordingCanvas();
});

afterEach(() => {
  cleanup();
  restoreCanvas();
});

interface Fixture {
  readonly harness: Harness;
  readonly frame: (times?: number) => void;
}

function renderChannel1(overrides: PatientOverrides = {}): Fixture {
  const harness = monitoredMachine(overrides, {
    setup: { ...profileWithChannels("none", "none") },
  });
  const [snapshot, setSnapshot] = createSignal<MachineSnapshot>(snapshotOf(harness));
  const [patient] = createSignal<PatientSnapshot | undefined>(patientWith(overrides));
  harness.actor.subscribe((next) => {
    setSnapshot(next);
  });
  const scheduler = new ManualScheduler();
  render(() =>
    createComponent(ChannelLayer, { snapshot, patient, clock: harness.clock, scheduler }),
  );
  return {
    harness,
    frame: (times = 1): void => {
      for (let count = 0; count < times; count += 1) {
        harness.clock.advanceBy(FRAME_MS);
        scheduler.fire();
      }
    },
  };
}

function fillsOf(): readonly RecordedFill[] {
  const entry = canvasAtTop(canvases, CHANNEL_1);
  if (entry === undefined) {
    throw new Error("No canvas for channel 1");
  }
  return entry.context.fills;
}

function extent(values: readonly number[]): number {
  return Math.max(...values) - Math.min(...values);
}

describe("the sense marker source", () => {
  const source = createSenseMarkerSource(() => [100, 200, 300], "#74C62C");

  it("L15-SYN-003 gives the markers with from <= time < to as filled down-pointing triangles in the trace colour", () => {
    const markers = source(100, 300);
    expect(markers.map((marker) => marker.atMs)).toEqual([100, 200]);
    expect(markers.every((marker) => marker.colour === "#74C62C")).toBe(true);
    expect(markers[0]?.glyph).toEqual({
      kind: "triangleDown",
      widthPx: 7,
      heightPx: 5,
      offsetAboveTracePx: 3,
    });
  });

  it("L15-SYN-003 OQ-163 OQ-336 the width is within the specified 6 to 8 px, the same at every size", () => {
    expect(SENSE_TRIANGLE.widthPx).toBeGreaterThanOrEqual(6);
    expect(SENSE_TRIANGLE.widthPx).toBeLessThanOrEqual(8);
  });

  it("L15-SYN-003 gives nothing for an empty range and reads the record for every request", () => {
    const times: number[] = [];
    const live = createSenseMarkerSource(() => times, "#fff");
    expect(live(0, 1000)).toEqual([]);
    times.push(500);
    expect(live(0, 1000)).toHaveLength(1);
    expect(live(500, 500)).toEqual([]);
  });
});

describe("sense triangles on channel 1", () => {
  it("L15-SYN-003 draws no triangle while Sync is off", () => {
    const fixture = renderChannel1();
    fixture.frame(3);
    qrs(fixture.harness);
    fixture.frame(5);
    expect(fillsOf()).toEqual([]);
  });

  it("L15-SYN-003 OQ-336 draws a 7 x 5 px filled triangle in the trace colour at the R peak of a sensed QRS", () => {
    const fixture = renderChannel1();
    tap(fixture.harness, "sync");
    fixture.frame(2);
    qrs(fixture.harness);
    fixture.frame(4);
    const fills = fillsOf();
    expect(fills).toHaveLength(1);
    const [fill] = fills;
    expect(fill?.colour).toBe(ECG_GREEN);
    const xs = fill?.points.map((point) => point.x) ?? [];
    const ys = fill?.points.map((point) => point.y) ?? [];
    expect(extent(xs)).toBe(SENSE_TRIANGLE.widthPx);
    expect(extent(ys)).toBe(SENSE_TRIANGLE.heightPx);
    expect(fill?.points).toHaveLength(3);
  });

  it("L15-SYN-003 points down: the tip is the lowest point and between the corners of the base", () => {
    const fixture = renderChannel1();
    tap(fixture.harness, "sync");
    qrs(fixture.harness);
    fixture.frame(5);
    const points = fillsOf().at(0)?.points ?? [];
    const lowest = Math.max(...points.map((point) => point.y));
    const tip = points.filter((point) => point.y === lowest);
    expect(tip).toHaveLength(1);
    const base = points.filter((point) => point.y !== lowest).map((point) => point.x);
    expect(tip[0]?.x).toBeGreaterThan(Math.min(...base));
    expect(tip[0]?.x).toBeLessThan(Math.max(...base));
  });

  it("L15-SYN-003 OQ-336 puts the tip 3 px above the highest point of the trace near the QRS", () => {
    const fixture = renderChannel1();
    tap(fixture.harness, "sync");
    qrs(fixture.harness);
    fixture.frame(5);
    const points = fillsOf().at(0)?.points ?? [];
    const tipY = Math.max(...points.map((point) => point.y));
    const tipX = points.find((point) => point.y === tipY)?.x ?? 0;
    const near = (canvasAtTop(canvases, CHANNEL_1)?.context.traced() ?? []).filter(
      (stroke) => Math.abs(stroke.x2 - tipX) <= 4,
    );
    const peakY = Math.min(...near.flatMap((stroke) => [stroke.y1, stroke.y2]));
    expect(tipY).toBeLessThanOrEqual(peakY - SENSE_TRIANGLE.gapAboveTracePx + 1);
    expect(tipY).toBeGreaterThanOrEqual(peakY - SENSE_TRIANGLE.gapAboveTracePx - 1);
  });

  it("L15-SYN-003 draws one triangle for each sensed QRS", () => {
    const fixture = renderChannel1();
    tap(fixture.harness, "sync");
    for (let beat = 0; beat < 3; beat += 1) {
      qrs(fixture.harness);
      fixture.frame(6);
    }
    expect(fillsOf()).toHaveLength(3);
  });

  it("L15-SYN-004 OQ-330 draws no triangle when channel 1 has no ECG source", () => {
    const fixture = renderChannel1({ attachments: { ecgLeads: { set: "limb5", off: ["RA"] } } });
    tap(fixture.harness, "sync");
    fixture.frame(8);
    qrs(fixture.harness);
    fixture.frame(5);
    expect(fillsOf()).toEqual([]);
  });

  it("L15-SYN-007 OQ-330 draws no triangle for VF, which has no QRS complex", () => {
    const rhythm = rhythmOfFixture(fixtureOf("vf"));
    const fixture = renderChannel1({ rhythm });
    tap(fixture.harness, "sync");
    const detector = detectFrom(fixture.harness, () => patientWith({ rhythm }));
    fixture.frame(40);
    detector.dispose();
    expect(fillsOf()).toEqual([]);
  });

  it("L15-SYN-003 OQ-330 draws a triangle for each beat the detector finds in sinus 60", () => {
    const rhythm = { ...SINUS_RHYTHM, rateBpm: 60 };
    const fixture = renderChannel1({ rhythm });
    tap(fixture.harness, "sync");
    const detector = detectFrom(fixture.harness, () => patientWith({ rhythm }));
    // The rhythm begins at 12 s of session time; the clock is at about 8 s when the device is on.
    fixture.frame(100);
    detector.dispose();
    expect(fillsOf().length).toBeGreaterThanOrEqual(5);
    expect(fillsOf().length).toBeLessThanOrEqual(6);
  });

  it("L15-SYN-003 keeps the triangles that were drawn when Sync is turned off", () => {
    const fixture = renderChannel1();
    tap(fixture.harness, "sync");
    qrs(fixture.harness);
    fixture.frame(5);
    tap(fixture.harness, "sync");
    fixture.frame(5);
    expect(fillsOf()).toHaveLength(1);
  });

  it("L15-SYN-003 draws the triangle on channel 1 only", () => {
    const harness = monitoredMachine({}, { setup: profileWithChannels("cascade", "none") });
    const [snapshot, setSnapshot] = createSignal<MachineSnapshot>(snapshotOf(harness));
    harness.actor.subscribe((next) => {
      setSnapshot(next);
    });
    const scheduler = new ManualScheduler();
    render(() =>
      createComponent(ChannelLayer, {
        snapshot,
        patient: () => patientWith(),
        clock: harness.clock,
        scheduler,
      }),
    );
    tap(harness, "sync");
    qrs(harness);
    for (let count = 0; count < 6; count += 1) {
      harness.clock.advanceBy(FRAME_MS);
      scheduler.fire();
    }
    expect(canvases).toHaveLength(2);
    expect(fillsOf()).toHaveLength(1);
    expect(canvasAtTop(canvases, CHANNEL_2)?.context.fills).toEqual([]);
  });
});
