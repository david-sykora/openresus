import { describe, expect, it } from "vitest";

import { click, profileWith, snapshotOf } from "./harness.test-support.js";
import { idleRig, manualRig, selectSync } from "./manual-rig.test-support.js";
import { qrs } from "./sync-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** The setup with the QRS markers switched off (`ecg.qrsMarker`, C3-ECG-008). */
const NO_MARKERS = profileWith({ ecg: { qrsMarker: false } });

/** The setup with the QRS markers switched on, the factory value. */
const MARKERS = profileWith({ ecg: { qrsMarker: true } });

function marksOf(harness: Harness): number {
  return snapshotOf(harness).context.monitoring.ecg.marks.length;
}

describe("the QRS markers in the sync modes", () => {
  it.each(["sync", "autoSync"] as const)(
    "C3-SYN-007 C3-ECG-008 OQ-709 %s mode marks every QRS even when the setup switches the markers off",
    (mode) => {
      const harness = idleRig(undefined, { setup: NO_MARKERS });
      selectSync(harness, mode);
      qrs(harness);
      harness.clock.advanceBy(800);
      qrs(harness);
      expect(marksOf(harness)).toBe(2);
    },
  );

  it("C3-SYN-007 C3-ECG-008 OQ-709 Async mode follows the setup: no marker when the setup switches them off", () => {
    const harness = idleRig(undefined, { setup: NO_MARKERS });
    selectSync(harness, "async");
    qrs(harness);
    expect(marksOf(harness)).toBe(0);
  });

  it("C3-SYN-007 C3-ECG-008 Async mode marks the QRS when the setup switches the markers on", () => {
    const harness = idleRig(undefined, { setup: MARKERS });
    selectSync(harness, "async");
    qrs(harness);
    expect(marksOf(harness)).toBe(1);
  });

  it("C3-ECG-008 SY22 the stored sync mode shows no marker outside manual mode when the setup switches them off", () => {
    const harness = idleRig(undefined, { setup: NO_MARKERS });
    selectSync(harness, "sync");
    click(harness, "monitor");
    qrs(harness);
    expect(marksOf(harness)).toBe(0);
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    qrs(harness);
    expect(marksOf(harness)).toBe(1);
  });

  it("C3-SYN-008 without a valid ECG on channel 1 there is no marker and no QRS for the synchronisation", () => {
    const harness = manualRig(null, { setup: NO_MARKERS });
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    expect(snapshotOf(harness).context.monitoring.ecg.upperValid).toBe(false);
    qrs(harness);
    expect(marksOf(harness)).toBe(0);
    expect(snapshotOf(harness).context.sync.lastQrsAtMs).toBeUndefined();
  });

  it.each(["sync", "autoSync"] as const)(
    "C3-SYN-006 SY18 %s mode stores the clock time of the latest QRS on a valid ECG",
    (mode) => {
      const harness = idleRig();
      selectSync(harness, mode);
      harness.clock.advanceBy(777);
      qrs(harness);
      expect(snapshotOf(harness).context.sync.lastQrsAtMs).toBe(harness.clock.now());
    },
  );

  it("C3-SYN-006 SY18 Async mode stores no QRS time, so SYNC fills at the next QRS after a change to Sync", () => {
    const harness = idleRig();
    selectSync(harness, "async");
    qrs(harness);
    expect(snapshotOf(harness).context.sync.lastQrsAtMs).toBeUndefined();
    selectSync(harness, "sync");
    expect(snapshotOf(harness).context.sync.lastQrsAtMs).toBeUndefined();
    harness.clock.advanceBy(300);
    qrs(harness);
    expect(snapshotOf(harness).context.sync.lastQrsAtMs).toBe(harness.clock.now());
  });

  it("C3-SYN-006 SY18 outside manual mode no QRS time is stored", () => {
    const harness = idleRig();
    click(harness, "monitor");
    qrs(harness);
    expect(snapshotOf(harness).context.sync.lastQrsAtMs).toBeUndefined();
  });
});
