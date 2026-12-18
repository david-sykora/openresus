import { afterEach, describe, expect, it } from "vitest";

import { L12_ANALYSIS_MS, L12_COLLECT_MS } from "../twelve-lead/twelve-lead-constants.js";
import { PATIENT_BOX_ID } from "./screen-targets.js";
import { waveformAreaOf } from "./selectors.js";
import { VIEW_COVER_ID, twelveLeadTargets } from "./twelve-lead-targets.js";
import {
  PROCEDURES_12_LEAD,
  PROCEDURES_KEY,
  effectsOfType,
  openFromProcedures,
  pressKey,
  startTwelveLead,
  startWithoutPatient,
  stopTwelveLeadRigs,
  touch,
  twelveLeadPatient,
  viewOf,
} from "./twelve-lead.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

afterEach(stopTwelveLeadRigs);

/** The middle of the key `12 Lead Analysis` of the ECG menu: right column, row 5 (y 691) of a menu with two rows of tabs (B8-ECG-055). */
const ECG_12_LEAD = { x: 443 + 79, y: 691 + 29 };

function openFromEcgMenu(rig: MachineRig): void {
  rig.send({ type: "window.open", window: "hr" });
  touch(rig, ECG_12_LEAD);
}

function analyse(rig: MachineRig): void {
  rig.advance(L12_COLLECT_MS);
  pressKey(rig, "now");
}

describe("MonitorB8 12-lead view: entry (B8-L12-003, B8-L12-004, B8-L12-005, B8-OPT-052, B8-ECG-055)", () => {
  it("B8-L12-003 B8-OPT-052 the Procedures key 12 Lead, Analysis opens the view in the real-time state, closing the menu", () => {
    const rig = startTwelveLead();
    touch(rig, PROCEDURES_KEY);
    expect(rig.snapshot().context.panel?.menu).toBe("procedures");
    touch(rig, PROCEDURES_12_LEAD);
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(viewOf(rig)).toMatchObject({ phase: "realTime", openedFrom: "procedures" });
  });

  it("B8-L12-004 B8-ECG-055 the ECG menu key 12 Lead Analysis opens the view in the real-time state", () => {
    const rig = startTwelveLead();
    openFromEcgMenu(rig);
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(viewOf(rig)).toMatchObject({ phase: "realTime", openedFrom: "ecgMenu" });
  });

  it("B8-L12-006 the view opens with any ECG cable or none", () => {
    for (const leads of [
      { set: "none", off: [] },
      { set: "limb3", off: [] },
      { set: "limb5", off: [] },
    ] as const) {
      const rig = startTwelveLead(leads);
      openFromProcedures(rig);
      expect(viewOf(rig).phase, leads.set).toBe("realTime");
    }
  });

  it("B8-L12-006 the view opens before the first patient snapshot, with Cable off", () => {
    const rig = startWithoutPatient();
    openFromProcedures(rig);
    expect(viewOf(rig)).toMatchObject({ phase: "realTime", message: "l12CableOff" });
  });

  it("B8-L12-009 B8-SCR-081 OQ-1492 the focus goes to the first enabled key, Settings", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    expect(rig.snapshot().context.focus).toBe("l12.key.settings");
  });

  it("B8-L12-005 B8-SCR-033 B8-L12-011 OQ-1489 the waveform area takes its full width when the view replaces the menu, and the sweeps then continue when the view closes", () => {
    const rig = startTwelveLead();
    touch(rig, PROCEDURES_KEY);
    expect(waveformAreaOf(rig.snapshot().context).area.left).toBe(642);
    rig.advance(2000);
    touch(rig, PROCEDURES_12_LEAD);
    const open = waveformAreaOf(rig.snapshot().context);
    expect(open.area.left).toBe(0);
    expect(open.originMs).toBe(2000);
    rig.advance(5000);
    rig.send({ type: "key.home" });
    const closed = waveformAreaOf(rig.snapshot().context);
    expect(closed).toEqual(open);
    expect(rig.snapshot().context.focus).toBe(PATIENT_BOX_ID);
  });

  it("B8-L12-005 OQ-1489 a view opened from the ECG menu is one width change, and Previous Menu narrows the area again", () => {
    const rig = startTwelveLead();
    rig.advance(1000);
    openFromEcgMenu(rig);
    expect(waveformAreaOf(rig.snapshot().context)).toEqual({
      area: { left: 0, width: 959 },
      originMs: 1000,
    });
    rig.advance(3000);
    pressKey(rig, "previousMenu");
    expect(waveformAreaOf(rig.snapshot().context)).toEqual({
      area: { left: 642, width: 317 },
      originMs: 4000,
    });
  });
});

describe("MonitorB8 12-lead view: message field and the 10 s count (B8-L12-012, B8-L12-013, B8-L12-014)", () => {
  it("B8-L12-012 shows the message of the cable and the electrodes in the field, with the first that applies", () => {
    const cases = [
      [{ set: "none", off: [] }, "l12CableOff"],
      [{ set: "limb3", off: [] }, "l12NoCable"],
      [{ set: "limb5", off: [] }, "l12NoCable"],
      [{ set: "twelveLead", off: ["V1", "V2", "V3", "V4", "V5", "V6"] }, "l12VLeadsOff"],
      [{ set: "twelveLead", off: ["LA"] }, "l12DiagLeadsNeeded"],
      [{ set: "twelveLead", off: [] }, "l12CollectingWave"],
    ] as const;
    for (const [leads, message] of cases) {
      const rig = startTwelveLead(leads);
      openFromProcedures(rig);
      expect(viewOf(rig).message, leads.set).toBe(message);
    }
  });

  it("B8-L12-013 B8-L12-014 the 10 s count: 9.999 s still collecting with 12 Lead Now greyed, 10.000 s the field is empty and the key active", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.advance(L12_COLLECT_MS - 1);
    expect(viewOf(rig).message).toBe("l12CollectingWave");
    expect(viewOf(rig).keys.find((key) => key.id === "now")?.enabled).toBe(false);
    rig.advance(1);
    expect(viewOf(rig).message).toBeUndefined();
    expect(viewOf(rig).keys.find((key) => key.id === "now")?.enabled).toBe(true);
  });

  it("B8-L12-013 counts from the later of the opening and the lead set becoming complete, and a lost electrode restarts the count", () => {
    const rig = startTwelveLead({ set: "twelveLead", off: ["V5"] });
    rig.advance(30_000);
    openFromProcedures(rig);
    expect(viewOf(rig).message).toBe("l12DiagLeadsNeeded");
    rig.send({
      type: "patient.updated",
      snapshot: twelveLeadPatient({ set: "twelveLead", off: [] }, 2),
    });
    rig.advance(9999);
    expect(viewOf(rig).message).toBe("l12CollectingWave");
    rig.send({
      type: "patient.updated",
      snapshot: twelveLeadPatient({ set: "twelveLead", off: ["V1"] }, 3),
    });
    expect(viewOf(rig).message).toBe("l12DiagLeadsNeeded");
    rig.send({
      type: "patient.updated",
      snapshot: twelveLeadPatient({ set: "twelveLead", off: [] }, 4),
    });
    rig.advance(1);
    expect(viewOf(rig).message).toBe("l12CollectingWave");
    rig.advance(9998);
    expect(viewOf(rig).message).toBe("l12CollectingWave");
    rig.advance(1);
    expect(viewOf(rig).message).toBeUndefined();
  });

  it("B8-L12-013 a snapshot that changes nothing does not restart the count", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.advance(6000);
    rig.send({ type: "patient.updated", snapshot: twelveLeadPatient(undefined, 2) });
    rig.advance(4000);
    expect(viewOf(rig).message).toBeUndefined();
  });

  it("B8-L12-014 12 Lead Now has no effect while greyed", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.advance(5000);
    pressKey(rig, "now");
    expect(viewOf(rig).phase).toBe("realTime");
    rig.advance(L12_ANALYSIS_MS);
    expect(effectsOfType(rig, "recordTwelveLead")).toEqual([]);
  });
});

describe("MonitorB8 12-lead view: 12 Lead Now, the analysis and the record (B8-L12-015, B8-L12-016, B8-L12-030)", () => {
  it("B8-L12-015 12 Lead Now starts the 0.8 s analysis with every key greyed, and takes the 10 s ending at the press", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    analyse(rig);
    const view = viewOf(rig);
    expect(view.phase).toBe("analysing");
    expect(view.analysis).toEqual({ pressMs: 10_000, windowStartMs: 0 });
    expect(view.keys.every((key) => !key.enabled)).toBe(true);
    rig.advance(L12_ANALYSIS_MS - 1);
    expect(viewOf(rig).phase).toBe("analysing");
    expect(effectsOfType(rig, "recordTwelveLead")).toEqual([]);
  });

  it("B8-L12-016 B8-L12-030 at the end of the analysis the machine makes one record effect, then one open request, and shows the report state", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    analyse(rig);
    rig.take();
    rig.advance(L12_ANALYSIS_MS);
    const effects = rig.take();
    expect(effects.map((effect) => effect.type)).toEqual([
      "recordTwelveLead",
      "openTwelveLeadView",
    ]);
    const [record, open] = effects;
    expect(record).toMatchObject({
      type: "recordTwelveLead",
      at: 10_800,
      windowStartMs: 0,
      ageYears: 50,
      ageDefaulted: true,
      sex: "male",
      sexDefaulted: true,
      clockText: "00:00:10",
    });
    expect(open).toMatchObject({ type: "openTwelveLeadView", reportId: viewOf(rig).shownRecordId });
    expect(viewOf(rig).phase).toBe("report");
  });

  it("B8-L12-030 sends no device action at the opening, at 12 Lead Now, in Settings, at Print or at Real-time View", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    pressKey(rig, "settings");
    pressKey(rig, "cancel");
    analyse(rig);
    rig.advance(L12_ANALYSIS_MS);
    pressKey(rig, "print");
    pressKey(rig, "realTimeView");
    pressKey(rig, "print");
    expect(
      effectsOfType(rig, "sendAction").filter((effect) =>
        JSON.stringify(effect).includes("twelveLeadAcquired"),
      ),
    ).toEqual([]);
  });

  it("B8-L12-018 B8-L12-020 Real-time View returns to the live traces, the record stays and Print opens the newest record", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    analyse(rig);
    rig.advance(L12_ANALYSIS_MS);
    const id = viewOf(rig).shownRecordId;
    rig.take();
    pressKey(rig, "realTimeView");
    expect(viewOf(rig).phase).toBe("realTime");
    expect(viewOf(rig).message).toBeUndefined();
    pressKey(rig, "print");
    expect(rig.take()).toContainEqual({ type: "openTwelveLeadView", reportId: id });
  });

  it("B8-L12-020 Print without a record has no effect", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.take();
    pressKey(rig, "print");
    expect(effectsOfType(rig, "openTwelveLeadView")).toEqual([]);
  });

  it("B8-L12-032 B8-L12-021 B8-SND-022 the workflow plays no tone but the touch tone, and a press on a greyed key plays none", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    rig.take();
    pressKey(rig, "sendToServer");
    expect(rig.take()).toEqual([]);
    analyse(rig);
    rig.advance(L12_ANALYSIS_MS);
    pressKey(rig, "print");
    const tones = rig
      .take()
      .filter((effect) => effect.type === "playTone" || effect.type === "stopTone");
    expect(tones.length).toBeGreaterThan(0);
    expect(tones.every((effect) => effect.type === "playTone" && effect.id === "tone-touch")).toBe(
      true,
    );
  });

  it("B8-L12-026 B8-SCR-075 OQ-1377 the cover of the view is its last target: disabled, not visited by the knob, over x 0..1279, y 108..856", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    const targets = twelveLeadTargets(viewOf(rig));
    expect(targets.at(-1)).toMatchObject({
      id: VIEW_COVER_ID,
      enabled: false,
      knob: false,
      rect: { x: 0, y: 108, width: 1280, height: 749 },
    });
    expect(targets.slice(0, -1).map((target) => target.id)).toEqual(
      viewOf(rig).keys.map((key) => `l12.key.${key.id}`),
    );
    expect(targets.filter((target) => target.knob).map((target) => target.id)).toEqual(
      targets.slice(0, -1).map((target) => target.id),
    );
    const saved = startTwelveLead();
    openFromProcedures(saved);
    pressKey(saved, "savedReports");
    expect(twelveLeadTargets(viewOf(saved)).at(-1)?.id).toBe(VIEW_COVER_ID);
    const settings = startTwelveLead();
    openFromProcedures(settings);
    pressKey(settings, "settings");
    expect(twelveLeadTargets(viewOf(settings)).at(-1)?.id).toBe(VIEW_COVER_ID);
  });

  it("B8-L12-009 B8-SCR-075 the knob visits the keys top to bottom and skips the greyed ones", () => {
    const rig = startTwelveLead();
    openFromProcedures(rig);
    const visited: (string | undefined)[] = [];
    for (let detent = 0; detent < 9; detent += 1) {
      rig.send({ type: "knob.rotate", delta: 1 });
      visited.push(rig.snapshot().context.focus);
    }
    expect(visited).toEqual([
      "l12.key.print",
      "l12.key.delete",
      "l12.key.stabilize",
      "l12.key.savedReports",
      "l12.key.previousMenu",
      "l12.key.settings",
      "l12.key.print",
      "l12.key.delete",
      "l12.key.stabilize",
    ]);
  });
});
