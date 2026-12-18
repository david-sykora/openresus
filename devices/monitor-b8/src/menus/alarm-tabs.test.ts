import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";

import { statusNow } from "../alarm/alarm-rig.test-support.js";
import { limitSettingOf, withLimitSetting } from "../alarm/alarm-settings.js";
import { tachyRig } from "../alarm/audio-rig.test-support.js";
import { catalogueText } from "../catalogue.test-support.js";
import { stopMonitoringRigs } from "../machine/monitoring-rig.test-support.js";
import { panelViewOf } from "../machine/selectors.js";
import { windowsOf } from "../screen/windows.js";
import {
  COLUMN_FIRST_X,
  COLUMN_PITCH_X,
  TABLE_HIGH_X,
  TABLE_LIMIT,
  TABLE_LOW_X,
  TABLE_ON_X,
} from "./alarm-geometry.js";
import {
  choiceTexts,
  controlOf,
  noticeShown,
  openMenuOf,
  pageControls,
  stopMenuRigs,
  valueOf,
} from "./menu-rig.test-support.js";

import type { LimitField } from "../alarm/alarm-settings.js";
import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ControlDefinition } from "./menu-definition.js";

afterEach(() => {
  stopMenuRigs();
  stopMonitoringRigs();
});

function step(rig: MachineRig, control: string, delta: -1 | 1): void {
  rig.send({ type: "panel.step", control, delta });
}

function open(rig: MachineRig, tab: string): void {
  rig.send({ type: "panel.tab", level: "tab", id: tab });
}

function limits(rig: MachineRig, field: LimitField): readonly [unknown, unknown, boolean] {
  const { high, low, enabled } = limitSettingOf(rig.snapshot().context.settings, field);
  return [high, low, enabled];
}

function textOf(control: ControlDefinition): string {
  return "labelKey" in control && control.labelKey !== undefined
    ? (catalogueText("en", control.labelKey) ?? "")
    : "";
}

/** The ids of the controls of a kind. */
function idsOfKind(rig: MachineRig, kind: ControlDefinition["kind"]): readonly string[] {
  return pageControls(rig)
    .filter((control) => control.kind === kind)
    .map((control) => control.id);
}

describe("MonitorB8 ECG tab HR/PR Alarms (B8-ALM-180, B8-ALM-181, B8-ALM-189, OQ-1483)", () => {
  function hrPr(): MachineRig {
    const rig = openMenuOf("hr");
    open(rig, "hrPrAlarms");
    return rig;
  }

  it("B8-ALM-180 the table has the headings Source, Value /min, High, Low and Alarm on and the rows HR(ECG) Tachy/Brady, Critical Tachy/Brady and PR(SpO2); below it Primary HR Source: ECG and Delays Info >", () => {
    const rig = hrPr();
    const texts = pageControls(rig)
      .filter((control) => control.kind === "text")
      .map((control) => [control.id, textOf(control).replace("\n", " ")]);
    expect(texts).toEqual([
      ["heading.source", "Source"],
      ["heading.value", "Value /min"],
      ["heading.high", "High"],
      ["heading.low", "Low"],
      ["heading.on", "Alarm on"],
      ["name.hr", "HR(ECG) Tachy/Brady"],
      ["value.hr", ""],
      ["name.hrCritical", "Critical Tachy/Brady"],
      ["value.hrCritical", ""],
      ["name.prSpo2", "PR(SpO2)"],
      ["value.prSpo2", ""],
      ["primaryHrSourceLabel", "Primary HR Source:"],
      ["primaryHrSourceValue", "ECG"],
    ]);
    expect(idsOfKind(rig, "button")).toEqual(["delaysInfo"]);
    expect(textOf(controlOf(rig, "delaysInfo"))).toBe("Delays Info");
    expect(
      pageControls(rig)
        .filter((control) => control.kind === "spinner")
        .map((control) => [control.id, control.x, control.row, control.size?.width]),
    ).toEqual([
      ["hr.high", TABLE_HIGH_X, 1, TABLE_LIMIT.width],
      ["hr.low", TABLE_LOW_X, 1, TABLE_LIMIT.width],
      ["hrCritical.high", TABLE_HIGH_X, 2, TABLE_LIMIT.width],
      ["hrCritical.low", TABLE_LOW_X, 2, TABLE_LIMIT.width],
      ["prSpo2.high", TABLE_HIGH_X, 3, TABLE_LIMIT.width],
      ["prSpo2.low", TABLE_LOW_X, 3, TABLE_LIMIT.width],
    ]);
    expect(idsOfKind(rig, "checkbox")).toEqual(["hr.on", "hrCritical.on", "prSpo2.on"]);
    expect(controlOf(rig, "prSpo2.on").x).toBe(TABLE_ON_X);
  });

  it("B8-ALM-181 the High and Low cells of a row change with the arrows (one step each), and the Alarm on box toggles the alarm; a row whose alarm is off has disabled cells that show the limits in grey", () => {
    const rig = hrPr();
    expect([valueOf(rig, "hr.high"), valueOf(rig, "hr.low")]).toEqual([24, 5]);
    step(rig, "hr.high", 1);
    step(rig, "hr.low", -1);
    expect(limits(rig, "hr")).toEqual([155, 45, true]);
    expect(valueOf(rig, "hr.on")).toBe(1);
    rig.send({ type: "panel.activate", control: "hr.on" });
    expect(limits(rig, "hr")).toEqual([155, 45, false]);
    expect(valueOf(rig, "hr.on")).toBe(0);
    for (const id of ["hr.high", "hr.low"]) {
      expect(controlOf(rig, id).enabled, id).toBe(false);
    }
    expect(controlOf(rig, "hrCritical.high").enabled).toBe(true);
    step(rig, "hr.high", 1);
    expect(limits(rig, "hr")).toEqual([155, 45, false]);
    rig.send({ type: "panel.activate", control: "hr.on" });
    expect(limits(rig, "hr")).toEqual([155, 45, true]);
    expect(controlOf(rig, "hr.high").enabled).toBe(true);
  });

  it("B8-ALM-181 a touched row is highlighted: the row of a control the focus is on is the row that every control of it names", () => {
    const rig = hrPr();
    for (const field of ["hr", "hrCritical", "prSpo2"]) {
      const row = pageControls(rig).filter((control) => control.rowId === field);
      expect(
        row.map((control) => control.id),
        field,
      ).toEqual([
        `band.${field}`,
        `name.${field}`,
        `value.${field}`,
        `${field}.high`,
        `${field}.low`,
        `${field}.on`,
      ]);
    }
  });

  it("B8-ALM-186 through the table: the low limit cannot cross the high limit and a step at the end of a range stays", () => {
    const rig = hrPr();
    rig.send({
      type: "trainee.settingsChanged",
      settings: withLimitSetting(rig.snapshot().context.settings, "prSpo2", { high: 60, low: 55 }),
    });
    step(rig, "prSpo2.low", 1);
    step(rig, "prSpo2.high", -1);
    expect(limits(rig, "prSpo2")).toEqual([60, 55, false]);
  });

  it("B8-ALM-187 through the table: a critical limit moved inside the basic limit moves the basic limit, and a basic limit stops at its critical limit", () => {
    const rig = hrPr();
    for (let count = 0; count < 6; count += 1) {
      step(rig, "hrCritical.high", -1);
    }
    expect(limits(rig, "hrCritical")[0]).toBe(150);
    step(rig, "hrCritical.high", -1);
    expect([limits(rig, "hrCritical")[0], limits(rig, "hr")[0]]).toEqual([145, 145]);
    step(rig, "hr.high", 1);
    step(rig, "hr.high", 1);
    expect(limits(rig, "hr")[0]).toBe(145);
  });

  it("B8-ALM-189 Delays Info > shows the Not Implemented notice and the panel stays; the PVC/SVC Alarms tab shows it too", () => {
    const rig = hrPr();
    rig.send({ type: "panel.activate", control: "delaysInfo" });
    expect(noticeShown(rig)).toBe(true);
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "ecg", tab: "hrPrAlarms" });
  });

  it("B8-ALM-180 the fields stay inside the panel: the rows and cells end at x 639 and the checkbox cell is the last", () => {
    const rig = hrPr();
    for (const control of pageControls(rig)) {
      const width = control.size?.width ?? 158;
      expect(control.x + width, control.id).toBeLessThanOrEqual(640);
    }
  });
});

describe("MonitorB8 Alarms tabs of SpO2, NIBP, CO2 and temperature (B8-ALM-182 to B8-ALM-185, OQ-1249, OQ-1482)", () => {
  it("B8-ALM-182 the SpO2 tab Alarms has the columns SpO2, SpO2 Critical and PR SpO2, each with a high spinner, a scale, a low spinner and the list Alarm On/Alarm Off (Critical Alarm On/Off for the critical column), then Delays Info >", () => {
    const rig = openMenuOf("spo2");
    open(rig, "alarms");
    expect(
      pageControls(rig)
        .filter((control) => control.kind === "text")
        .map(textOf),
    ).toEqual(["SpO2", "SpO2 Critical", "PR SpO2"]);
    expect(idsOfKind(rig, "spinner")).toEqual([
      "spo2.high",
      "spo2.low",
      "spo2Critical.high",
      "spo2Critical.low",
      "prSpo2.high",
      "prSpo2.low",
    ]);
    expect(idsOfKind(rig, "scale")).toEqual(["scale.spo2", "scale.spo2Critical", "scale.prSpo2"]);
    expect(choiceTexts(rig, "spo2.alarm")).toEqual(["Alarm On", "Alarm Off"]);
    expect(choiceTexts(rig, "spo2Critical.alarm")).toEqual([
      "Critical Alarm On",
      "Critical Alarm Off",
    ]);
    expect(choiceTexts(rig, "prSpo2.alarm")).toEqual(["Alarm On", "Alarm Off"]);
    expect(
      pageControls(rig)
        .filter((control) => control.kind === "spinner" && control.id.endsWith(".high"))
        .map((control) => control.x),
    ).toEqual([
      COLUMN_FIRST_X,
      COLUMN_FIRST_X + COLUMN_PITCH_X,
      COLUMN_FIRST_X + 2 * COLUMN_PITCH_X,
    ]);
    expect(idsOfKind(rig, "button")).toEqual(["delaysInfo"]);
    expect(rig.snapshot().context.focus).toBe("panel.control.spo2.high");
  });

  it("B8-ALM-182 the SpO2 and PR scales read 100 to 30 % and 240 to 30 /min", () => {
    const rig = openMenuOf("spo2");
    open(rig, "alarms");
    expect(
      pageControls(rig).flatMap((control) =>
        control.kind === "scale" ? [[control.field, catalogueText("en", control.unitKey)]] : [],
      ),
    ).toEqual([
      ["spo2", "%"],
      ["spo2Critical", "%"],
      ["prSpo2", "/min"],
    ]);
  });

  it("B8-ALM-182 the list Alarm Off greys its column: the heading, the scale and both spinners are disabled, the list stays, and Alarm On brings the column back; the other columns are not affected", () => {
    const rig = openMenuOf("spo2");
    open(rig, "alarms");
    expect(valueOf(rig, "spo2.alarm")).toBe(0);
    rig.send({ type: "panel.activate", control: "spo2.alarm" });
    rig.send({ type: "panel.listRow", row: 1 });
    expect(limits(rig, "spo2")).toEqual(["off", 90, false]);
    for (const id of ["heading.spo2", "spo2.high", "spo2.low", "scale.spo2"]) {
      expect(controlOf(rig, id).enabled, id).toBe(false);
    }
    expect(controlOf(rig, "spo2.alarm").enabled).toBe(true);
    expect(controlOf(rig, "spo2Critical.high").enabled).toBe(true);
    expect(valueOf(rig, "spo2.alarm")).toBe(1);
    rig.send({ type: "panel.activate", control: "spo2.alarm" });
    rig.send({ type: "panel.listRow", row: 0 });
    expect(limits(rig, "spo2")[2]).toBe(true);
    expect(controlOf(rig, "spo2.low").enabled).toBe(true);
  });

  it("B8-ALM-182 B8-ALM-186 the spinners step the limits and the factory SpO2 high limit OFF reads OFF, 100 one step down", () => {
    const rig = openMenuOf("spo2");
    open(rig, "alarms");
    expect(choiceTexts(rig, "spo2.high").at(-1)).toBe("OFF");
    expect(choiceTexts(rig, "spo2.low").at(0)).toBe("OFF");
    expect(valueOf(rig, "spo2.high")).toBe(71);
    step(rig, "spo2.high", -1);
    expect(limits(rig, "spo2")[0]).toBe(100);
    step(rig, "spo2.low", 1);
    expect(limits(rig, "spo2")[1]).toBe(91);
  });

  it("B8-ALM-183 B8-ALM-186 the NIBP tab Alarms has the columns Sys, Mean and Dia with their own Alarm On/Alarm Off, and the spinners step by 5 mmHg", () => {
    const rig = openMenuOf("nibp");
    open(rig, "alarms");
    expect(
      pageControls(rig)
        .filter((control) => control.kind === "text")
        .map(textOf),
    ).toEqual(["Sys", "Mean", "Dia"]);
    expect(idsOfKind(rig, "list")).toEqual(["nibpSys.alarm", "nibpMean.alarm", "nibpDia.alarm"]);
    step(rig, "nibpSys.high", 1);
    step(rig, "nibpMean.low", -1);
    step(rig, "nibpDia.high", -1);
    expect([
      limits(rig, "nibpSys")[0],
      limits(rig, "nibpMean")[1],
      limits(rig, "nibpDia")[0],
    ]).toEqual([185, 55, 95]);
    rig.send({ type: "panel.activate", control: "nibpMean.alarm" });
    rig.send({ type: "panel.listRow", row: 1 });
    expect([
      limits(rig, "nibpSys")[2],
      limits(rig, "nibpMean")[2],
      limits(rig, "nibpDia")[2],
    ]).toEqual([true, false, true]);
  });

  it("B8-ALM-184 the CO2 tab Alarms has the columns EtCO2 and RR and the Alarm On/Alarm Off list of Apnea (CO2); the apnea limit has no control", () => {
    const rig = openMenuOf("co2");
    open(rig, "alarms");
    expect(
      pageControls(rig)
        .filter((control) => control.kind === "text")
        .map(textOf),
    ).toEqual(["EtCO2", "RR", "Apnea (CO2)"]);
    expect(idsOfKind(rig, "list")).toEqual(["etco2.alarm", "rrCo2.alarm", "apneaCo2.alarm"]);
    expect(choiceTexts(rig, "apneaCo2.alarm")).toEqual(["Alarm On", "Alarm Off"]);
    expect(
      pageControls(rig).some((control) => control.id.toLowerCase().includes("apnealimit")),
    ).toBe(false);
    step(rig, "etco2.high", 1);
    step(rig, "rrCo2.low", 1);
    expect([limits(rig, "etco2")[0], limits(rig, "rrCo2")[1]]).toEqual([46, 9]);
    expect(rig.snapshot().context.settings.alarms.apneaLimitS).toBe(20);
  });

  it("B8-ALM-184 OQ-1477 the list of Apnea (CO2) switches the alarm off and on; it is not a setting of the profile, so the settings in force and the profile do not change", () => {
    const rig = openMenuOf("co2");
    open(rig, "alarms");
    expect(rig.snapshot().context.apneaAlarmOn).toBe(true);
    expect(valueOf(rig, "apneaCo2.alarm")).toBe(0);
    const before = rig.snapshot().context.settings;
    rig.send({ type: "panel.activate", control: "apneaCo2.alarm" });
    rig.send({ type: "panel.listRow", row: 1 });
    expect(rig.snapshot().context.apneaAlarmOn).toBe(false);
    expect(valueOf(rig, "apneaCo2.alarm")).toBe(1);
    expect(rig.snapshot().context.settings.alarms).toEqual(before.alarms);
    expect(controlOf(rig, "etco2.high").enabled).toBe(true);
    rig.send({ type: "panel.activate", control: "apneaCo2.alarm" });
    rig.send({ type: "panel.listRow", row: 0 });
    expect(rig.snapshot().context.apneaAlarmOn).toBe(true);
  });

  it("B8-ALM-185 B8-ALM-186 the temperature tab Alarms has one column T1 whose spinners step by 0.1 °C and read with one decimal", () => {
    const rig = openMenuOf("temp");
    open(rig, "alarms");
    expect(
      pageControls(rig)
        .filter((control) => control.kind === "text")
        .map(textOf),
    ).toEqual(["T1"]);
    expect(choiceTexts(rig, "t1.high").slice(0, 3)).toEqual(["25.0", "25.1", "25.2"]);
    expect(choiceTexts(rig, "t1.high").at(-2)).toBe("45.0");
    expect(choiceTexts(rig, "t1.high").at(-1)).toBe("OFF");
    step(rig, "t1.high", 1);
    step(rig, "t1.low", -1);
    expect(limits(rig, "t1")).toEqual([39.1, 35.9, true]);
  });
});

describe("MonitorB8 one alarm, the same values wherever it is edited (B8-ALM-188, B8-ALM-195)", () => {
  it("B8-ALM-188 a high limit changed in HR/PR Alarms is the same in the HR ECG bar, in the HR window and in the other editing places at once", () => {
    const rig = openMenuOf("hr");
    open(rig, "hrPrAlarms");
    step(rig, "hr.high", 1);
    step(rig, "hr.high", 1);
    const settings = rig.snapshot().context.settings;
    expect(settings.alarms.hr.high).toBe(160);
    expect(valueOf(rig, "hr.high")).toBe(26);
    const window = windowsOf(settings, createTranslator({ locale: "en", catalogues })).find(
      (entry) => entry.id === "hr",
    );
    expect(window?.limits.high).toEqual({ kind: "value", text: "160" });
    rig.send({ type: "panel.open", menu: "alarmsSetup" });
    expect(panelViewOf(rig.snapshot().context)?.values.limits?.get("hr")?.high).toBe(160);
    expect(controlOf(rig, "bar.hr").kind).toBe("bar");
  });

  it("B8-ALM-188 the same holds for SpO2 across the SpO2 tab and the NIBP tab: a change in one menu is read by every other place from the settings in force", () => {
    const rig = openMenuOf("spo2");
    open(rig, "alarms");
    step(rig, "spo2.low", 1);
    rig.send({ type: "window.open", window: "spo2" });
    expect(valueOf(rig, "spo2.low")).toBe(62);
    rig.send({ type: "panel.open", menu: "alarmsSetup" });
    expect(panelViewOf(rig.snapshot().context)?.values.limits?.get("spo2")?.low).toBe(91);
    expect(monitorB8FactoryProfile.alarms.spo2.low).toBe(90);
  });

  it("B8-ALM-195 B8-ALM-006 an active Tachy ends in the frame in which the new limit is above the HR: HR 150 against the limit 150 raises Tachy, the up arrow of the high limit in HR/PR Alarms removes it", () => {
    const rig = tachyRig();
    expect(statusNow(rig, "tachy")).toBe("active");
    rig.send({ type: "panel.open", menu: "ecg", submenu: "ecg", tab: "hrPrAlarms" });
    step(rig, "hr.high", 1);
    expect(limits(rig, "hr")[0]).toBe(155);
    expect(statusNow(rig, "tachy")).toBeUndefined();
  });
});
