import { afterEach, describe, expect, it } from "vitest";

import { RETENTION_LIMIT_MS } from "../power/retention.js";
import { AGE_BOX } from "../screen/twelve-lead-layout.js";
import { L12_ANALYSIS_MS, L12_COLLECT_MS } from "../twelve-lead/twelve-lead-constants.js";
import {
  openFromProcedures,
  pressKey,
  startTwelveLead,
  stopTwelveLeadRigs,
  touch,
} from "./twelve-lead.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

afterEach(stopTwelveLeadRigs);

/** Confirms an age of 50 years and records one analysis, then closes the view. */
function confirmAndRecord(rig: MachineRig): void {
  openFromProcedures(rig);
  rig.advance(L12_COLLECT_MS);
  pressKey(rig, "settings");
  touch(rig, { x: AGE_BOX.left + AGE_BOX.width - 20, y: AGE_BOX.top + 29 });
  pressKey(rig, "confirm");
  pressKey(rig, "now");
  rig.advance(L12_ANALYSIS_MS);
  rig.send({ type: "key.home" });
}

function switchOff(rig: MachineRig): void {
  rig.send({ type: "press.power" });
  rig.send({ type: "press.power" });
}

describe("MonitorB8 12-lead settings and records over the power states (B8-PWR-006, B8-PWR-025, B8-PWR-045, B8-L12-025, B8-L12-031)", () => {
  it("B8-L12-025 B8-PWR-006 OQ-1493 the confirmed age stays until the next switch-on with the button, which clears it; the view is closed and the record stays", () => {
    const rig = startTwelveLead();
    confirmAndRecord(rig);
    expect(rig.snapshot().context.twelveLead.patient.ageYears).toBe(50);
    openFromProcedures(rig);
    switchOff(rig);
    expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
    expect(rig.snapshot().context.twelveLead.patient.ageYears).toBe(50);
    rig.send({ type: "press.power" });
    expect(rig.snapshot().context.twelveLead.patient).toEqual({
      sex: undefined,
      ageYears: undefined,
    });
    expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
    expect(rig.snapshot().context.twelveLead.records).toHaveLength(1);
  });

  it("B8-L12-031 B8-PWR-025 OQ-1493 the records stay after a switch-off and a switch-on, and a new record is added after them", () => {
    const rig = startTwelveLead();
    confirmAndRecord(rig);
    switchOff(rig);
    rig.send({ type: "press.power" });
    openFromProcedures(rig);
    rig.advance(L12_COLLECT_MS);
    pressKey(rig, "now");
    rig.advance(L12_ANALYSIS_MS);
    expect(rig.snapshot().context.twelveLead.records).toHaveLength(2);
  });

  it("B8-PWR-045 B8-L12-025 OQ-1493 a restart less than 15 min after a mains loss keeps the confirmed values, 15 min takes the profile and clears them, records stay either way", () => {
    for (const [wait, kept] of [
      [RETENTION_LIMIT_MS - 1, true],
      [RETENTION_LIMIT_MS, false],
    ] as const) {
      const rig = startTwelveLead();
      confirmAndRecord(rig);
      rig.send({ type: "server.setMains", on: false, source: "instructor" });
      expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
      rig.advance(wait);
      rig.send({ type: "server.setMains", on: true, source: "instructor" });
      expect(rig.power(), String(wait)).toBe("on");
      expect(rig.snapshot().context.twelveLead.patient.ageYears, String(wait)).toBe(
        kept ? 50 : undefined,
      );
      expect(rig.snapshot().context.twelveLead.records, String(wait)).toHaveLength(1);
      expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
    }
  });

  it("B8-PWR-006 the view that was open at a mains loss is gone after the restart, with the main screen and no focus", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.advance(1000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
    expect(rig.snapshot().context.focus).toBeUndefined();
    expect(rig.snapshot().context.panel).toBeUndefined();
  });

  it("B8-L12-013 a count that was running when the view was lost does not fire after the restart", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.advance(L12_COLLECT_MS + 5000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    rig.advance(L12_COLLECT_MS);
    expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
  });
});
