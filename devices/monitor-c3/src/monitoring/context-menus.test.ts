import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorC3FactoryProfile } from "@openresus/protocol";
import type { MonitorC3Mode } from "@openresus/protocol";

import { pressOnRow, openContextMenu } from "../menus/context-menu.js";
import { plainText } from "../plain-text.js";
import { freshMonitoring } from "./channel-state.js";
import { SCALE_INDEXES, scaleRowKey } from "./co2.js";
import { ROW_IDS, contextRowsOf } from "./context-menus.js";
import { CURVE_SPEEDS, GAIN_CHOICES, gainRowKey, leadRowKey, speedRowKey } from "./ecg-display.js";
import { viewOf } from "./fixtures.test-support.js";

import type { ChannelSettings } from "../menus/area-hooks.js";
import type { ContextRow } from "../menus/context-menu.js";
import type { FieldId } from "../menus/field-order.js";

function rowsOf(
  field: FieldId,
  mode: MonitorC3Mode = "monitoring",
  patch: Partial<ChannelSettings> = {},
): readonly ContextRow[] {
  const rows = contextRowsOf(field, viewOf(mode, patch));
  if (rows === undefined) {
    throw new Error(`No menu for ${field}`);
  }
  return rows;
}

function ids(rows: readonly ContextRow[]): readonly string[] {
  return rows.map((row) => row.id);
}

describe("alarm rows", () => {
  it("C3-ALM-007 greys the alarm rows, which can be highlighted but have no effect on a press", () => {
    for (const field of ["parameter1", "parameter2", "parameter3", "parameter5"] as const) {
      const alarmRows = rowsOf(field).filter((row) => row.greyed === true);
      expect(alarmRows.length, field).toBeGreaterThanOrEqual(2);
      const menu = openContextMenu(field, rowsOf(field));
      for (const [index, row] of menu.rows.entries()) {
        if (row.greyed === true) {
          expect(pressOnRow({ ...menu, row: index }), `${field} ${row.id}`).toBe("none");
        }
      }
    }
  });

  it("C3-ALM-007 reads `Alarm ON`, `Autolimits` and `VT/VF alarm ON` (OQ-635)", () => {
    const keys = rowsOf("parameter1").map((row) => row.textKey);
    expect(keys).toEqual([
      "device.monitorC3.field.hr",
      "device.monitorC3.menu.alarmOn",
      "device.monitorC3.menu.autolimits",
      "device.monitorC3.menu.vtVfAlarmOn",
    ]);
  });
});

describe("parameter menus", () => {
  it("C3-ECG-028 gives the HR menu the rows HR, Alarm ON, Autolimits and VT/VF alarm ON", () => {
    expect(ids(rowsOf("parameter1"))).toEqual(["title", "alarm", "autolimits", "vtVfAlarm"]);
    expect(rowsOf("parameter1").map((row) => row.greyed === true)).toEqual([
      false,
      true,
      true,
      true,
    ]);
  });

  it("C3-ECG-033 C3-ECG-028 shows the Not Implemented notice on the first row, which has the jog symbol", () => {
    for (const field of [
      "parameter1",
      "parameter2",
      "parameter3",
      "parameter5",
      "curve1",
      "curve3",
      "curve4",
    ] as const) {
      const [first] = rowsOf(field);
      expect(first?.kind, field).toBe("notice");
      expect(first?.jogSymbol, field).toBe(true);
      expect(first?.greyed, field).toBeUndefined();
    }
  });

  it("C3-SPO-007 gives the SpO2 menu the rows SpO2, Fast averaging on, Sens. Normal, Alarm ON and Autolimits", () => {
    const rows = rowsOf("parameter2");
    expect(ids(rows)).toEqual(["title", "fastAveraging", "sensitivity", "alarm", "autolimits"]);
    expect(rows.map((row) => row.kind)).toEqual(["notice", "notice", "notice", "action", "action"]);
    expect(rows.map((row) => row.jogSymbol === true)).toEqual([true, false, true, false, false]);
    expect(pressOnRow({ ...openContextMenu("parameter2", rows), row: 1 })).toBe("notice");
    expect(pressOnRow({ ...openContextMenu("parameter2", rows), row: 2 })).toBe("notice");
  });

  it("C3-SPO-008 gives the PR menu the rows PR, Alarm ON and Autolimits", () => {
    expect(ids(rowsOf("parameter3"))).toEqual(["title", "alarm", "autolimits"]);
  });

  it("C3-CO2-013 gives the CO2 parameter menu the rows CO2, unit, scale, Alarm ON and Autolimits", () => {
    const rows = rowsOf("parameter5");
    expect(ids(rows)).toEqual(["title", "unit", "scale", "alarm", "autolimits"]);
    expect(rows.at(1)?.textKey).toBe("device.monitorC3.unit.mmHg");
    expect(rows.at(2)?.textKey).toBe("device.monitorC3.menu.scale.s60");
  });

  it("C3-NBP-026 C3-SCR-052 gives the NIBP field the rows NIBP, Alarm ON and Autolimits, the first with the jog symbol and the others greyed (OQ-627)", () => {
    const rows = contextRowsOf("parameter4", viewOf()) ?? [];
    expect(rows.map((row) => row.textKey)).toEqual([
      "device.monitorC3.field.nibp",
      "device.monitorC3.menu.alarmOn",
      "device.monitorC3.menu.autolimits",
    ]);
    expect(rows.map((row) => row.kind)).toEqual(["notice", "action", "action"]);
    expect(rows.map((row) => row.greyed === true)).toEqual([false, true, true]);
    expect(rows.at(0)?.jogSymbol).toBe(true);
  });
});

describe("ECG curve menu", () => {
  it("C3-ECG-026 gives curve fields 1 and 2 the rows ECG, lead, sweep, gain and the filter row", () => {
    for (const field of ["curve1", "curve2"] as const) {
      const rows = rowsOf(field);
      expect(ids(rows)).toEqual(["title", "lead", "sweep", "gain", "filter"]);
      expect(rows.map((row) => row.kind)).toEqual([
        "notice",
        "closingValue",
        "closingValue",
        "closingValue",
        "action",
      ]);
    }
  });

  it("C3-ECG-026 shows the current values: Auto II/DE, 25 mm/s and x1 at a fresh switch-on, III for curve field 2", () => {
    const rows = rowsOf("curve1");
    expect(rows.at(1)?.textKey).toBe("device.monitorC3.menu.lead.auto");
    expect(rows.at(2)?.textKey).toBe("device.monitorC3.menu.speed.v25");
    expect(rows.at(3)?.textKey).toBe("device.monitorC3.menu.gain.x1");
    expect(rowsOf("curve2").at(1)?.textKey).toBe("device.monitorC3.menu.lead.iii");
  });

  it("C3-ECG-026 reads `20 Hz filter on` while the filter is off and `20 Hz filter Off` while it is on, as an action row without a value icon", () => {
    const off = rowsOf("curve1").at(4);
    expect(off?.textKey).toBe("device.monitorC3.menu.filterOn");
    expect(off?.kind).toBe("action");
    expect(off?.greyed).toBeUndefined();
    const fresh = freshMonitoring(monitorC3FactoryProfile).display;
    const on = rowsOf("curve1", "monitoring", { display: { ...fresh, filter20Hz: true } }).at(4);
    expect(on?.textKey).toBe("device.monitorC3.menu.filterOff");
  });

  it("C3-ECG-027 OQ-598 closes the menu on the confirm of every value row and lists the values in rotation order", () => {
    const rows = rowsOf("curve1");
    const lead = rows.at(1);
    expect(lead?.valueCount).toBe(9);
    expect(lead?.valueTextKeys?.slice(0, 3)).toEqual([
      "device.monitorC3.menu.lead.auto",
      "device.monitorC3.menu.lead.de",
      "device.monitorC3.menu.lead.i",
    ]);
    expect(rows.at(2)?.valueTextKeys).toEqual([
      "device.monitorC3.menu.speed.v12p5",
      "device.monitorC3.menu.speed.v25",
      "device.monitorC3.menu.speed.v50",
    ]);
    expect(rows.at(3)?.valueTextKeys).toEqual([
      "device.monitorC3.menu.gain.auto",
      "device.monitorC3.menu.gain.x025",
      "device.monitorC3.menu.gain.x05",
      "device.monitorC3.menu.gain.x1",
      "device.monitorC3.menu.gain.x2",
    ]);
  });

  it("C3-ECG-032 lists the chest leads Lead V1 to Lead V6 only while the lead set is twelveLead", () => {
    expect(rowsOf("curve1", "monitoring", { leadSet: "twelveLead" }).at(1)?.valueCount).toBe(15);
    expect(rowsOf("curve1", "monitoring", { leadSet: "limb3" }).at(1)?.valueCount).toBe(9);
  });

  it("C3-ECG-004 OQ-597 greys the lead row and the gain row of curve field 1 in AED and manual mode and keeps the sweep and filter rows", () => {
    for (const mode of ["aed", "manual"] as const) {
      const rows = rowsOf("curve1", mode);
      expect(rows.map((row) => row.greyed === true)).toEqual([false, true, false, true, false]);
      expect(rows.at(1)?.textKey).toBe("device.monitorC3.menu.lead.auto");
      expect(rows.at(3)?.textKey).toBe("device.monitorC3.menu.gain.x1");
    }
  });

  it("C3-ECG-004 OQ-638 keeps the gain row of curve field 2 working in AED and manual mode", () => {
    expect(rowsOf("curve2", "aed").map((row) => row.greyed === true)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it("C3-ECG-004 shows the monitoring lead and gain again in monitoring mode", () => {
    const leads = { curve1: "II", curve2: "III" } as const;
    const fresh = freshMonitoring(monitorC3FactoryProfile).display;
    const patch = { leads, display: { ...fresh, ecgGain: 2 } } as const;
    expect(rowsOf("curve1", "aed", patch).at(1)?.textKey).toBe("device.monitorC3.menu.lead.auto");
    expect(rowsOf("curve1", "monitoring", patch).at(1)?.textKey).toBe(
      "device.monitorC3.menu.lead.ii",
    );
    expect(rowsOf("curve1", "monitoring", patch).at(3)?.textKey).toBe(
      "device.monitorC3.menu.gain.x2",
    );
    expect(rowsOf("curve1", "aed", patch).at(3)?.textKey).toBe("device.monitorC3.menu.gain.x1");
  });
});

describe("pleth and CO2 curve menus", () => {
  it("C3-SPO-013 OQ-607 gives the pleth menu the rows Pleth and the sweep", () => {
    const rows = rowsOf("curve3");
    expect(ids(rows)).toEqual(["title", "sweep"]);
    expect(rows.at(1)?.textKey).toBe("device.monitorC3.menu.speed.v25");
    expect(rows.at(1)?.kind).toBe("closingValue");
  });

  it("C3-CO2-007 gives the CO2 curve menu the rows CO2, unit, sweep and scale with the current values", () => {
    const rows = rowsOf("curve4");
    expect(ids(rows)).toEqual(["title", "unit", "sweep", "scale"]);
    expect(rows.at(1)?.textKey).toBe("device.monitorC3.unit.mmHg");
    expect(rows.at(2)?.textKey).toBe("device.monitorC3.menu.speed.v6p25");
    expect(rows.at(3)?.textKey).toBe("device.monitorC3.menu.scale.s60");
    expect(rows.at(2)?.valueCount).toBe(4);
    expect(rows.at(3)?.valueCount).toBe(3);
  });

  it("C3-CO2-008 lists the scales of the current unit and keeps the position of the scale when the unit changes", () => {
    const fresh = freshMonitoring(monitorC3FactoryProfile).display;
    const kpa = rowsOf("curve4", "monitoring", {
      display: { ...fresh, co2Unit: "kPa", co2Scale: 1 },
    });
    expect(kpa.at(1)?.textKey).toBe("device.monitorC3.unit.kPa");
    expect(kpa.at(3)?.textKey).toBe("device.monitorC3.menu.scale.k107");
    expect(kpa.at(3)?.valueTextKeys).toEqual([
      "device.monitorC3.menu.scale.k80",
      "device.monitorC3.menu.scale.k107",
      "device.monitorC3.menu.scale.k133",
    ]);
  });

  it("C3-ECG-005 gives curve field 2 the CO2 menu in the pacer view and curve field 1 the ECG menu", () => {
    expect(ids(rowsOf("curve2", "pacer"))).toEqual(["title", "unit", "sweep", "scale"]);
    expect(ids(rowsOf("curve1", "pacer"))).toEqual(["title", "lead", "sweep", "gain", "filter"]);
  });

  it("C3-ECG-026 names the rows by stable ids for the events of the menu", () => {
    expect(ROW_IDS.lead).toBe("lead");
    expect(ROW_IDS.filter).toBe("filter");
  });
});

describe("the lead row after the lead set left twelveLead", () => {
  it("C3-ECG-032 OQ-718 keeps the chest lead that is shown in the list, so the row shows it", () => {
    const rows = rowsOf("curve2", "monitoring", {
      leadSet: "limb5",
      leads: { curve1: "auto", curve2: "V1" },
    });
    const lead = rows.find((row) => row.id === ROW_IDS.lead);
    expect(lead?.textKey).toBe(leadRowKey("V1"));
    expect(lead?.valueCount).toBe(10);
  });

  it("C3-ECG-032 OQ-718 offers no chest lead that is not shown while the lead set is a limb set", () => {
    const rows = rowsOf("curve2", "monitoring", { leadSet: "limb5" });
    expect(rows.find((row) => row.id === ROW_IDS.lead)?.valueCount).toBe(9);
  });
});

describe("the texts of the value rows", () => {
  it("C3-SCR-034 writes the speeds, gains and kPa scales of the rows with the decimal comma in Czech", () => {
    const cs = createTranslator({ locale: "cs", catalogues });
    const en = createTranslator({ locale: "en", catalogues });
    expect(CURVE_SPEEDS.map((speed) => plainText(cs, speedRowKey(speed)))).toEqual([
      "12,5 mm/s",
      "25 mm/s",
      "50 mm/s",
    ]);
    expect(plainText(cs, speedRowKey(3.13))).toBe("3,13 mm/s");
    expect(GAIN_CHOICES.map((gain) => plainText(cs, gainRowKey(gain)))).toEqual([
      "Auto",
      "x0,25",
      "x0,5",
      "x1",
      "x2",
    ]);
    expect(SCALE_INDEXES.map((index) => plainText(cs, scaleRowKey("kPa", index)))).toEqual([
      "0 - 8,0",
      "0 - 10,7",
      "0 - 13,3",
    ]);
    expect(SCALE_INDEXES.map((index) => plainText(en, scaleRowKey("kPa", index)))).toEqual([
      "0 - 8.0",
      "0 - 10.7",
      "0 - 13.3",
    ]);
  });
});
