import { afterEach, describe, expect, it } from "vitest";

import { L12_ANALYSIS_MS, L12_COLLECT_MS } from "../twelve-lead/twelve-lead-constants.js";
import { playedTones } from "./machine-rig.test-support.js";
import { monitorViewOf } from "./selectors.js";
import {
  PROCEDURES_KEY,
  effectsOfType,
  openFromProcedures,
  pressKey,
  startTwelveLead,
  stopTwelveLeadRigs,
  touch,
  twelveLeadPatient,
  viewOf,
} from "./twelve-lead.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

afterEach(stopTwelveLeadRigs);

/**
 * The middle of the heart rate window (covered by the view, y 108..320) and of the NIBP window (covered down
 * to y 856, visible at y 857..955), of `Alarms Setup`, `Monitor Setup`, `NIBP Start` and `Freeze/ Snapshot`
 * (B8-SCR-044, B8-SCR-049 to B8-SCR-061, B8-L12-005).
 */
const POINTS = {
  hr: { x: 1119, y: 214 },
  nibpCovered: { x: 1119, y: 800 },
  nibpVisible: { x: 1119, y: 906 },
  alarmsSetup: { x: 158, y: 988 },
  monitorSetup: { x: 268, y: 988 },
  nibpStart: { x: 914, y: 988 },
  freeze: { x: 805, y: 988 },
  patientBox: { x: 1046, y: 55 },
} as const;

function openAndPress(rig: MachineRig): void {
  openFromProcedures(rig);
  rig.advance(L12_COLLECT_MS);
  pressKey(rig, "now");
  rig.take();
}

describe("MonitorB8 12-lead view: leaving during the analysis (B8-L12-019, B8-PWR-025)", () => {
  it("B8-L12-019 Home during the analysis closes the view and makes no record and no action", () => {
    const rig = startTwelveLead();
    openAndPress(rig);
    rig.advance(300);
    rig.send({ type: "key.home" });
    expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
    rig.advance(L12_ANALYSIS_MS);
    expect(rig.take()).toEqual([]);
    expect(rig.snapshot().context.twelveLead.records).toEqual([]);
  });

  it("B8-L12-019 B8-PWR-025 switching off during the analysis makes no record and no action but powerChanged", () => {
    const rig = startTwelveLead();
    openAndPress(rig);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    rig.advance(5000);
    expect(effectsOfType(rig, "recordTwelveLead")).toEqual([]);
    expect(effectsOfType(rig, "openTwelveLeadView")).toEqual([]);
    expect(rig.snapshot().context.twelveLead).toMatchObject({ view: undefined, records: [] });
  });

  it("B8-L12-019 B8-PWR-025 a mains loss during the analysis makes no record and no action", () => {
    const rig = startTwelveLead();
    openAndPress(rig);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(rig.power()).toBe("powerFail");
    rig.advance(5000);
    expect(effectsOfType(rig, "recordTwelveLead")).toEqual([]);
    expect(effectsOfType(rig, "openTwelveLeadView")).toEqual([]);
    expect(rig.snapshot().context.twelveLead).toMatchObject({ view: undefined, records: [] });
  });

  it("B8-L12-019 Previous Menu is greyed during the analysis and a touch on it has no effect", () => {
    const rig = startTwelveLead();
    openAndPress(rig);
    pressKey(rig, "previousMenu");
    expect(viewOf(rig).phase).toBe("analysing");
  });

  it("B8-L12-019 a lead that comes off during the analysis does not stop it, and the record is made", () => {
    const rig = startTwelveLead();
    openAndPress(rig);
    rig.advance(200);
    rig.send({
      type: "patient.updated",
      snapshot: twelveLeadPatient({ set: "twelveLead", off: ["V3"] }, 2),
    });
    expect(viewOf(rig).phase).toBe("analysing");
    rig.advance(L12_ANALYSIS_MS - 200);
    expect(effectsOfType(rig, "recordTwelveLead")).toHaveLength(1);
    expect(viewOf(rig).phase).toBe("report");
  });
});

describe("MonitorB8 12-lead view: the menus around it (B8-L12-026, B8-SCR-090)", () => {
  it("B8-L12-026 OQ-1489 OQ-1492 Previous Menu returns to Procedures, or to the ECG menu, as the view came from", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "previousMenu");
    expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "procedures" });
    const ecg = startTwelveLead();
    ecg.send({ type: "window.open", window: "hr" });
    touch(ecg, { x: 443 + 79, y: 691 + 29 });
    pressKey(ecg, "previousMenu");
    expect(ecg.snapshot().context.panel).toMatchObject({
      menu: "ecg",
      submenu: "ecg",
      tab: "setup",
    });
  });

  it("B8-L12-026 Previous Menu of the report state returns to the menu too, and the record stays", () => {
    const rig = startTwelveLead();
    openAndPress(rig);
    rig.advance(L12_ANALYSIS_MS);
    pressKey(rig, "previousMenu");
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "procedures" });
    expect(rig.snapshot().context.twelveLead.records).toHaveLength(1);
  });

  it("B8-L12-026 OQ-1492 Home closes the view in every state and moves the focus to the patient box", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "settings");
    rig.send({ type: "key.home" });
    expect(rig.snapshot().context.twelveLead.view).toBeUndefined();
    expect(rig.snapshot().context.focus).toBe("patientBox");
    expect(rig.snapshot().context.panel).toBeUndefined();
  });

  it("B8-L12-026 Alarms Setup, Monitor Setup, Procedures and the visible part of the NIBP window replace the view as they replace a menu panel", () => {
    const cases = [
      [POINTS.alarmsSetup, "alarmsSetup"],
      [POINTS.monitorSetup, "monitorSetup"],
      [PROCEDURES_KEY, "procedures"],
      [POINTS.nibpVisible, "nibp"],
    ] as const;
    for (const [point, menu] of cases) {
      const rig = startTwelveLead();
      openFromProcedures(rig);
      touch(rig, point);
      expect(rig.snapshot().context.twelveLead.view, menu).toBeUndefined();
      expect(rig.snapshot().context.panel?.menu, menu).toBe(menu);
    }
  });

  it("B8-L12-026 OQ-1377 a touch on a part of the screen the view covers has no effect: the windows under it included, no menu, no tone, no change of the focus", () => {
    const covered = [
      POINTS.hr,
      POINTS.nibpCovered,
      { x: 1119, y: 856 },
      { x: 600, y: 400 },
      { x: 3, y: 110 },
      { x: 1279, y: 108 },
    ];
    for (const point of covered) {
      const rig = startTwelveLead();
      openFromProcedures(rig);
      rig.take();
      const focus = rig.snapshot().context.focus;
      touch(rig, point);
      expect(viewOf(rig).phase, JSON.stringify(point)).toBe("realTime");
      expect(rig.snapshot().context.panel, JSON.stringify(point)).toBeUndefined();
      expect(rig.snapshot().context.focus, JSON.stringify(point)).toBe(focus);
      expect(playedTones(rig.take()), JSON.stringify(point)).toEqual([]);
    }
  });

  it("B8-L12-026 OQ-1377 the edge of the cover: y 856 is covered and y 857 is the NIBP window, which replaces the view", () => {
    const covered = startTwelveLead();
    openFromProcedures(covered);
    touch(covered, { x: 1119, y: 856 });
    expect(viewOf(covered).phase).toBe("realTime");
    const visible = startTwelveLead();
    openFromProcedures(visible);
    touch(visible, { x: 1119, y: 857 });
    expect(visible.snapshot().context.twelveLead.view).toBeUndefined();
    expect(visible.snapshot().context.panel?.menu).toBe("nibp");
  });

  it("B8-L12-026 a touch inside the view on a key, as before, still acts, and a greyed key takes no touch", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "settings");
    expect(viewOf(rig).phase).toBe("settings");
    const greyed = startTwelveLead();
    openFromProcedures(greyed);
    pressKey(greyed, "now");
    expect(viewOf(greyed).phase).toBe("realTime");
  });

  it("B8-L12-026 the other keys of the menu bar act with the view open and leave it open", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    touch(rig, POINTS.freeze);
    expect(viewOf(rig).phase).toBe("realTime");
    expect(rig.snapshot().context.messages.entries.map((entry) => entry.key)).toContain(
      "notImplemented",
    );
    touch(rig, POINTS.nibpStart);
    expect(rig.snapshot().context.nibp.phase).not.toBe("idle");
    expect(viewOf(rig).phase).toBe("realTime");
  });

  it("B8-L12-011 the monitoring continues while the view is open: the channels see new patients and QRS complexes, and the Not Implemented notice times out", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.send({ type: "patient.qrs", at: rig.clock.now() });
    rig.advance(1000);
    rig.send({ type: "patient.qrs", at: rig.clock.now() });
    rig.advance(5000);
    rig.send({
      type: "patient.updated",
      snapshot: twelveLeadPatient({ set: "twelveLead", off: ["RA"] }, 2),
    });
    expect(monitorViewOf(rig.snapshot().context).ecg[0].lead).toBe("III");
    expect(viewOf(rig).message).toBe("l12DiagLeadsNeeded");
    pressKey(rig, "delete");
    expect(rig.snapshot().context.messages.entries.map((entry) => entry.key)).toContain(
      "notImplemented",
    );
    rig.advance(3000);
    expect(rig.snapshot().context.messages.entries.map((entry) => entry.key)).not.toContain(
      "notImplemented",
    );
    expect(viewOf(rig).phase).toBe("realTime");
  });
});

describe("MonitorB8 12-lead view: Delete, Filter and Stabilize Baseline (B8-L12-022)", () => {
  it("B8-L12-022 Delete and Filter show the Not Implemented notice and leave the view as it is", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "delete");
    expect(rig.snapshot().context.messages.entries.map((entry) => entry.key)).toEqual([
      "notImplemented",
    ]);
    expect(viewOf(rig).phase).toBe("realTime");
    rig.advance(L12_COLLECT_MS);
    pressKey(rig, "now");
    rig.advance(L12_ANALYSIS_MS);
    pressKey(rig, "filter");
    expect(viewOf(rig).phase).toBe("report");
  });

  it("B8-L12-022 Stabilize Baseline is checked at the opening and toggles without any other effect", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    const checked = (): boolean | undefined =>
      viewOf(rig).keys.find((key) => key.id === "stabilize")?.checked;
    expect(checked()).toBe(true);
    const before = rig.snapshot().context.monitoring;
    pressKey(rig, "stabilize");
    expect(checked()).toBe(false);
    pressKey(rig, "stabilize");
    expect(checked()).toBe(true);
    expect(rig.snapshot().context.monitoring).toBe(before);
  });
});
