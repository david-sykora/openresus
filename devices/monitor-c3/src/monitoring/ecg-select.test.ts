import { describe, expect, it } from "vitest";

import { monitorC3FactoryProfile } from "@openresus/protocol";

import { freshMonitoring } from "./channel-state.js";
import {
  TRACE_START_DELAY_MS,
  applyEcgSelection,
  refreshAutoGain,
  selectEcgSpeed,
  selectGain,
  selectLead,
  toggleFilter,
} from "./ecg-select.js";
import { patientWith, rhythmStartingAt } from "./fixtures.test-support.js";

import type { MonitoringState } from "./channel-state.js";

const FRESH: MonitoringState = freshMonitoring(monitorC3FactoryProfile);
const CABLE = patientWith({ attachments: { ecgLeads: { set: "limb5", off: [] } } });

describe("choices in the ECG curve menu", () => {
  it("C3-ECG-015 OQ-678 EC20 changes the label at once, clears the field and starts the trace 1 s later at the left edge", () => {
    const next = selectLead(FRESH, "curve2", "aVF", CABLE, "monitoring", 5000);
    expect(next.ecg.leads.curve2).toBe("aVF");
    expect(next.ecg.leads.curve1).toBe("auto");
    expect(next.ecg.traceFrom.curve2).toBe(5000 + TRACE_START_DELAY_MS);
    expect(next.ecg.signal.curve2).toEqual({ lostSince: undefined, off: false });
    expect(TRACE_START_DELAY_MS).toBe(1000);
  });

  it("C3-ECG-032 shows the no-signal line for a lead that is not valid", () => {
    const next = selectLead(FRESH, "curve1", "V1", CABLE, "monitoring", 0);
    expect(next.ecg.signal.curve1).toEqual({ lostSince: undefined, off: true });
  });

  it("C3-ECG-015 clears the QRS markers when the lead of the upper curve changes", () => {
    const withMarks = { ...FRESH, ecg: { ...FRESH.ecg, marks: [100, 200] } };
    expect(selectLead(withMarks, "curve1", "II", CABLE, "monitoring", 0).ecg.marks).toEqual([]);
    expect(selectLead(withMarks, "curve2", "II", CABLE, "monitoring", 0).ecg.marks).toEqual([
      100, 200,
    ]);
  });

  it("C3-ECG-010 applies the gain to all ECG curves and keeps it until switch-off", () => {
    const next = selectGain(FRESH, 0.5, CABLE, "monitoring", 0);
    expect(next.display.ecgGain).toBe(0.5);
    expect(FRESH.display.ecgGain).toBe(1);
  });

  it("C3-ECG-010 OQ-599 picks the gain for Auto from the QRS height of the ECG curves", () => {
    const next = selectGain(FRESH, "auto", CABLE, "monitoring", 0);
    expect(next.display.ecgGain).toBe("auto");
    expect([0.25, 0.5, 1, 2]).toContain(next.ecg.autoGain);
    expect(next.ecg.autoGainRhythm).toBe(`sinus:0:${String(CABLE.rhythm.seed)}:0`);
  });

  it("C3-ECG-010 evaluates Auto again for a new rhythm and not for the same one", () => {
    const auto = selectGain(FRESH, "auto", CABLE, "monitoring", 0);
    const same = refreshAutoGain(auto, CABLE, "monitoring", 9000, false);
    expect(same).toBe(auto);
    const other = patientWith({
      attachments: { ecgLeads: { set: "limb5", off: [] } },
      rhythm: rhythmStartingAt(CABLE.rhythm, 30_000),
    });
    const again = refreshAutoGain(auto, other, "monitoring", 31_000, false);
    expect(again.ecg.autoGainRhythm).toBe(`sinus:30000:${String(CABLE.rhythm.seed)}:0`);
  });

  it("C3-ECG-010 does not evaluate anything while the gain is fixed", () => {
    expect(refreshAutoGain(FRESH, CABLE, "monitoring", 0, true)).toBe(FRESH);
  });

  it("C3-ECG-012 sets the sweep of all ECG curves and clears the markers of the old sweep", () => {
    const withMarks = { ...FRESH, ecg: { ...FRESH.ecg, marks: [100] } };
    const next = selectEcgSpeed(withMarks, 50);
    expect(next.display.ecgSpeed).toBe(50);
    expect(next.ecg.marks).toEqual([]);
  });

  it("C3-ECG-016 EC21 EC22 toggles the 20 Hz filter for all ECG curves", () => {
    const on = toggleFilter(FRESH);
    expect(on.display.filter20Hz).toBe(true);
    expect(toggleFilter(on).display.filter20Hz).toBe(false);
  });

  it("C3-ECG-027 MO12 applies a confirmed row by its index: lead, gain and sweep", () => {
    const lead = applyEcgSelection(
      FRESH,
      { field: "curve2", rowId: "lead", valueIndex: 4 },
      CABLE,
      "monitoring",
      0,
    );
    expect(lead.ecg.leads.curve2).toBe("III");
    const gain = applyEcgSelection(
      FRESH,
      { field: "curve1", rowId: "gain", valueIndex: 1 },
      CABLE,
      "monitoring",
      0,
    );
    expect(gain.display.ecgGain).toBe(0.25);
    const sweep = applyEcgSelection(
      FRESH,
      { field: "curve1", rowId: "sweep", valueIndex: 0 },
      CABLE,
      "monitoring",
      0,
    );
    expect(sweep.display.ecgSpeed).toBe(12.5);
  });

  it("C3-ECG-027 ignores a row or an index that does not exist", () => {
    expect(
      applyEcgSelection(
        FRESH,
        { field: "curve1", rowId: "lead", valueIndex: 99 },
        CABLE,
        "monitoring",
        0,
      ),
    ).toBe(FRESH);
    expect(
      applyEcgSelection(
        FRESH,
        { field: "curve1", rowId: "gain", valueIndex: 99 },
        CABLE,
        "monitoring",
        0,
      ),
    ).toBe(FRESH);
    expect(
      applyEcgSelection(
        FRESH,
        { field: "curve1", rowId: "other", valueIndex: 0 },
        CABLE,
        "monitoring",
        0,
      ),
    ).toBe(FRESH);
  });

  it("C3-ECG-027 offers the chest leads in the lead row only with the lead set twelveLead", () => {
    const twelve = patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } });
    const chest = applyEcgSelection(
      FRESH,
      { field: "curve1", rowId: "lead", valueIndex: 9 },
      twelve,
      "monitoring",
      0,
    );
    expect(chest.ecg.leads.curve1).toBe("V1");
    const limb = applyEcgSelection(
      FRESH,
      { field: "curve1", rowId: "lead", valueIndex: 9 },
      CABLE,
      "monitoring",
      0,
    );
    expect(limb).toBe(FRESH);
  });

  it("C3-ECG-032 OQ-718 keeps the shown chest lead on a confirm without rotation after the lead set left twelveLead", () => {
    const shown = selectLead(
      FRESH,
      "curve2",
      "V3",
      patientWith({ attachments: { ecgLeads: { set: "twelveLead", off: [] } } }),
      "monitoring",
      0,
    );
    const kept = applyEcgSelection(
      shown,
      { field: "curve2", rowId: "lead", valueIndex: 9 },
      CABLE,
      "monitoring",
      0,
    );
    expect(kept.ecg.leads.curve2).toBe("V3");
    const moved = applyEcgSelection(
      shown,
      { field: "curve2", rowId: "lead", valueIndex: 0 },
      CABLE,
      "monitoring",
      0,
    );
    expect(moved.ecg.leads.curve2).toBe("auto");
  });
});
