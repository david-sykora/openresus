import { cleanup } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";

import { limitSettingOf, withLimitSetting } from "../alarm/alarm-settings.js";
import { NO_DISPLAYED_VALUES } from "../alarm/displayed-values.js";
import { IDLE_MENU_SCENE } from "../menus/idle-scene.js";
import { pageOf } from "../menus/menu-pages.js";
import { liveMenu } from "../menus/menu-scene.js";
import { AUDIO_BELL } from "./alarm-panel-layout.js";
import {
  PATIENT,
  all,
  boxOf,
  control,
  nth,
  menuNamed,
  one,
  rectOf,
  renderPanel,
} from "./alarm-panel.test-support.js";
import { centredCapTops } from "./label-lines.js";
import { controlBox } from "./panel-layout.js";
import { AUDIO_BELL_PATH } from "./Symbols.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

afterEach(cleanup);

/** The box `[left, top, right, bottom]` of the coordinate pairs of a path made of `M`, `L` and `C` with absolute coordinates (the control points of a curve lie inside the hull of the drawn curve). */
function pathExtent(path: string): readonly number[] {
  const numbers = (path.match(/[\d.]+/gu) ?? []).map(Number);
  const xs = numbers.filter((_value, index) => index % 2 === 0);
  const ys = numbers.filter((_value, index) => index % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function texts(root: Element, testId: string): readonly string[] {
  return all(root, `[data-testid='${testId}']`).map((text) => text.textContent);
}

describe("MonitorB8 Alarm Priorities: the page (B8-ALM-167, B8-ALM-168, OQ-1480)", () => {
  const TAB = { type: "panel.tab", level: "tab", id: "alarmPriorities" } as const;

  it("B8-ALM-167 OQ-1480 the group keys stand at the left in the first three rows and the selected one (ECG) is drawn as an active key; the list at the right has a row per alarm with its label and the current priority", () => {
    const view = renderPanel({ menu: "alarmsSetup", events: [TAB] });
    const keys = ["group.ecg", "group.invasive", "group.other"].map((id) => control(view, id));
    expect(keys.map((key) => key.getAttribute("data-active"))).toEqual(["true", "false", "false"]);
    expect(
      keys.map((key) => [...key.querySelectorAll("text")].map((text) => text.textContent)),
    ).toEqual([["ECG"], ["Invasive Pressures"], ["Other Parameters"]]);
    expect(
      keys.map((key) => key.querySelector("[data-testid='control-body']")?.getAttribute("fill")),
    ).toEqual([SCREEN_THEME.buttonActive, SCREEN_THEME.buttonFill, SCREEN_THEME.buttonFill]);
    expect(boxOf("alarmsSetup", "alarmPriorities", "group.ecg")).toEqual([12, 222, 158, 58]);
    const rows = ["priority.tachy", "priority.brady", "priority.leadsOff", "priority.vTach"].map(
      (id) => control(view, id),
    );
    expect(rows.map((row) => texts(row, "field-label").join(" "))).toEqual([
      "Tachy/PR high",
      "Brady/PR low",
      "ECG leads off",
      "V Tach",
    ]);
    expect(rows.map((row) => texts(row, "list-value")[0])).toEqual([
      "Medium",
      "Medium",
      "Medium",
      "High",
    ]);
    expect(boxOf("alarmsSetup", "alarmPriorities", "priority.tachy")).toEqual([443, 222, 158, 58]);
  });

  it("B8-ALM-167 selecting the group Other Parameters selects its key and draws its eight rows; the list of a row that is open is drawn under it with the current priority as listSelected", () => {
    const view = renderPanel({
      menu: "alarmsSetup",
      events: [TAB, { type: "panel.activate", control: "group.other" }],
      scene: { group: "other" },
    });
    expect(control(view, "group.other").getAttribute("data-active")).toBe("true");
    expect(control(view, "group.ecg").getAttribute("data-active")).toBe("false");
    expect(all(view, "[data-testid='panel-control'][data-kind='list']")).toHaveLength(8);
    const open = renderPanel({
      menu: "alarmsSetup",
      events: [TAB, { type: "panel.activate", control: "priority.tachy" }],
    });
    const rows = all(open, "[data-testid='list-row']");
    expect(rows.map((row) => row.textContent)).toEqual(["High", "Medium", "Low"]);
    expect(rows.map((row) => row.getAttribute("data-selected"))).toEqual([
      "false",
      "true",
      "false",
    ]);
    expect(one(rows[1] ?? open, "rect").getAttribute("fill")).toBe(SCREEN_THEME.listSelected);
    const [x, y, width] = rectOf(one(nth(rows, 0), "rect"));
    expect([x, y, width]).toEqual([443, 222 + 58, 158]);
  });

  it("B8-ALM-168 the last row of Other Parameters, Apnea (CO2), opens a list of two rows that ends inside the panel", () => {
    const other = renderPanel({
      menu: "alarmsSetup",
      events: [
        TAB,
        { type: "panel.activate", control: "group.other" },
        { type: "panel.activate", control: "priority.apneaCo2" },
      ],
      scene: { group: "other" },
    });
    const rows = all(other, "[data-testid='list-row']");
    expect(rows).toHaveLength(2);
    const last = rectOf(one(nth(rows, 1), "rect"));
    expect((last[1] ?? 0) + (last[3] ?? 0)).toBeLessThanOrEqual(955);
  });
});

describe("MonitorB8 Audible & Visual: the page (B8-ALM-169, OQ-1481)", () => {
  const TAB = { type: "panel.tab", level: "tab", id: "audibleVisual" } as const;

  it("B8-ALM-169 OQ-1481 the two keys stand at x 72 in the rows 0 and 1, the radio group at x 72 in the rows 3 to 7 (y 455, 532, 610, 687, 765) with two-line labels, the heading in one line at x 11 with its capitals at y 398, and exactly one radio shows its dot", () => {
    const view = renderPanel({ menu: "alarmsSetup", events: [TAB] });
    expect(
      ["activateAll", "pauseAll5"].map((id) =>
        [...control(view, id).querySelectorAll("text")].map((text) => text.textContent),
      ),
    ).toEqual([
      ["Activate All", "Audible Alarms"],
      ["Pause All Audio", "for 5 min"],
    ]);
    const box = (id: string): readonly number[] => boxOf("alarmsSetup", "audibleVisual", id);
    expect(box("activateAll")).toEqual([72, 222, 158, 58]);
    expect(box("pauseAll5")).toEqual([72, 300, 158, 58]);
    const groups = ["none", "apnea", "ecg", "apneaEcg", "all"];
    const radios = groups.map((group) => control(view, `audioOff.${group}`));
    expect(groups.map((group) => box(`audioOff.${group}`))).toEqual([
      [72, 455, 158, 58],
      [72, 532, 158, 58],
      [72, 610, 158, 58],
      [72, 687, 158, 58],
      [72, 765, 158, 58],
    ]);
    expect(
      radios.map((radio) => radio.querySelectorAll("[data-testid='mark-dot']").length),
    ).toEqual([1, 0, 0, 0, 0]);
    expect(all(view, "[data-testid='mark-dot']")).toHaveLength(1);
    expect(radios.map((radio) => texts(radio, "control-label"))).toEqual([
      ["None"],
      ["Apnea", "Audio Off"],
      ["ECG", "Audio Off"],
      ["Apnea & ECG", "Audio Off"],
      ["All Alarms", "Audio Off"],
    ]);
    expect(radios.flatMap((radio) => texts(radio, "field-label"))).toEqual([]);
    const heading = one(control(view, "audioOffHeading"), "[data-testid='alarm-text']");
    expect(heading.textContent).toBe("Set audible alarms permanently Off");
    expect(control(view, "audioOffHeading").querySelectorAll("text")).toHaveLength(1);
    expect(heading.getAttribute("x")).toBe("11");
    expect(Number(heading.getAttribute("y"))).toBe(baselineOf(398, "field"));
    expect(heading.getAttribute("text-anchor")).not.toBe("middle");
  });

  it("B8-ALM-150 the dot follows the audio-off group of the settings in force", () => {
    const view = renderPanel({
      menu: "alarmsSetup",
      events: [TAB],
      settings: {
        ...monitorB8FactoryProfile,
        alarms: { ...monitorB8FactoryProfile.alarms, audioOffGroup: "apneaEcg" },
      },
    });
    expect(
      control(view, "audioOff.apneaEcg").querySelectorAll("[data-testid='mark-dot']"),
    ).toHaveLength(1);
    expect(
      control(view, "audioOff.none").querySelectorAll("[data-testid='mark-dot']"),
    ).toHaveLength(0);
  });

  it("B8-ALM-169 OQ-1481 the volume block: Alarm Volume for: at x 308 (capitals y 226), the section labels at x 317 (capitals y 253 and 348), the spinners at x 443 (y 277, 373 and 455, 158 x 58 px) with the speakers, the bells 22 x 24 px centred at x 395 on the spinners (white and in alarmLowFill) and Alarm Light / % right-aligned at x 433 and centred on its spinner", () => {
    const view = renderPanel({ menu: "alarmsSetup", events: [TAB] });
    const textAt = (id: string): Element => one(control(view, id), "[data-testid='alarm-text']");
    const placeOf = (id: string): readonly [number, number] => [
      Number(textAt(id).getAttribute("x")),
      Number(textAt(id).getAttribute("y")),
    ];
    expect(texts(control(view, "volumeHeading"), "alarm-text")).toEqual(["Alarm Volume for:"]);
    expect(placeOf("volumeHeading")).toEqual([308, baselineOf(226, "field")]);
    expect(texts(control(view, "volumeHighMediumLabel"), "alarm-text")).toEqual([
      "High & Medium Priority",
    ]);
    expect(placeOf("volumeHighMediumLabel")).toEqual([317, baselineOf(253, "field")]);
    expect(texts(control(view, "volumeLowLabel"), "alarm-text")).toEqual(["Low Priority"]);
    expect(placeOf("volumeLowLabel")).toEqual([317, baselineOf(348, "field")]);
    const box = (id: string): readonly number[] => boxOf("alarmsSetup", "audibleVisual", id);
    expect(box("volumeHighMedium")).toEqual([443, 277, 158, 58]);
    expect(box("volumeLow")).toEqual([443, 373, 158, 58]);
    expect(box("lightPercent")).toEqual([443, 455, 158, 58]);
    const volumes = ["volumeHighMedium", "volumeLow"].map((id) => control(view, id));
    expect(volumes.map((volume) => texts(volume, "spinner-value"))).toEqual([["7"], ["7"]]);
    expect(volumes.flatMap((volume) => texts(volume, "field-label"))).toEqual([]);
    for (const volume of volumes) {
      expect(volume.querySelectorAll("[data-testid='speaker-small']")).toHaveLength(1);
      expect(volume.querySelectorAll("[data-testid='speaker-large']")).toHaveLength(1);
      expect(volume.querySelectorAll("[data-testid='control-bell']")).toHaveLength(1);
    }
    const bells = volumes.map((volume) => one(volume, "[data-testid='control-bell']"));
    expect(bells.map((bell) => bell.getAttribute("transform"))).toEqual([
      "translate(384 294)",
      "translate(384 390)",
    ]);
    expect(bells.map((bell) => bell.getAttribute("fill"))).toEqual([
      SCREEN_THEME.menuText,
      SCREEN_THEME.alarmLowFill,
    ]);
    const extent = pathExtent(AUDIO_BELL_PATH);
    expect(extent).toEqual([0, 0, 22, 24]);
    expect([384 + (extent[2] ?? 0) / 2, 294 + (extent[3] ?? 0)]).toEqual([395, 318]);
    expect([AUDIO_BELL.width, AUDIO_BELL.height]).toEqual([22, 24]);
    expect(texts(control(view, "lightPercent"), "field-label")).toEqual(["Alarm Light", "%"]);
    const light = [
      ...control(view, "lightPercent").querySelectorAll("[data-testid='field-label']"),
    ];
    expect(light.map((line) => line.getAttribute("x"))).toEqual(["433", "433"]);
    expect(light.map((line) => line.getAttribute("text-anchor"))).toEqual(["end", "end"]);
    expect(light.map((line) => Number(line.getAttribute("y")))).toEqual(
      centredCapTops(2, 455, 58, 28, "field").map((top) => baselineOf(top, "field")),
    );
    expect(texts(control(view, "lightPercent"), "spinner-value")).toEqual(["100"]);
    expect(
      control(view, "lightPercent").querySelectorAll("[data-testid='control-bell']"),
    ).toHaveLength(0);
    expect(volumes.map((volume) => volume.getAttribute("data-kind"))).toEqual(["volume", "volume"]);
  });

  it.each(["en", "cs", "uk"])(
    "B8-ALM-169 in %s the radio labels have at most two lines that fit their key (120 px beside the mark), the heading ends before the bells and every text of the volume block ends inside the panel",
    (locale) => {
      const view = renderPanel({ menu: "alarmsSetup", events: [TAB], locale });
      for (const group of ["none", "apnea", "ecg", "apneaEcg", "all"]) {
        const lines = texts(control(view, `audioOff.${group}`), "control-label");
        expect(lines.length, `${locale} ${group}`).toBeLessThanOrEqual(2);
        for (const line of lines) {
          expect(textWidthPx(line, "button"), `${locale} ${group} ${line}`).toBeLessThanOrEqual(
            158 - 30 - 8,
          );
        }
      }
      const widthOf = (id: string, left: number): number =>
        left + textWidthPx(texts(control(view, id), "alarm-text")[0] ?? "", "field");
      expect(widthOf("audioOffHeading", 11)).toBeLessThan(384);
      for (const id of ["volumeHeading", "volumeHighMediumLabel", "volumeLowLabel"]) {
        expect(
          widthOf(id, id === "volumeHeading" ? 308 : 317),
          `${locale} ${id}`,
        ).toBeLessThanOrEqual(639);
      }
      const light = texts(control(view, "lightPercent"), "field-label");
      expect(light).toHaveLength(2);
      for (const line of light) {
        expect(433 - textWidthPx(line, "field"), `${locale} ${line}`).toBeGreaterThan(230);
      }
    },
  );

  it("B8-ALM-169 B8-SCR-085 a spinner in the edit state is filled editFill with its value in editText", () => {
    const view = renderPanel({
      menu: "alarmsSetup",
      events: [TAB, { type: "panel.activate", control: "volumeLow" }],
    });
    const field = one(control(view, "volumeLow"), "[data-testid='spinner-field']");
    expect(field.getAttribute("fill")).toBe(SCREEN_THEME.editFill);
    expect(
      one(control(view, "volumeLow"), "[data-testid='spinner-value']").getAttribute("fill"),
    ).toBe(SCREEN_THEME.editText);
  });

  it("B8-ALM-169 B8-SCR-071 the controls stay inside the panel and below the tabs: no box reaches the footer line at y 872", () => {
    const menu = liveMenu(menuNamed("alarmsSetup"), IDLE_MENU_SCENE);
    for (const tab of ["alarmLimits", "alarmPriorities", "audibleVisual"]) {
      for (const entry of pageOf(menu, { submenu: undefined, tab }).controls) {
        const box = controlBox(entry, 1);
        expect(box.left + box.width, entry.id).toBeLessThanOrEqual(640);
        expect(box.top + box.height, entry.id).toBeLessThan(872);
      }
    }
  });
});

describe("MonitorB8 Alarms tabs: the columns (B8-ALM-182 to B8-ALM-185, OQ-1482)", () => {
  const SPO2_TAB = { type: "panel.tab", level: "tab", id: "alarms" } as const;

  it("B8-ALM-182 OQ-1482 OQ-1373 a column has its heading, the high spinner, the scale, the low spinner and the Alarm On list one under the other: 158 px wide, the columns 198 px apart from x 46", () => {
    const view = renderPanel({ menu: "spo2", events: [SPO2_TAB], displayed: PATIENT });
    const [x, y, width, height] = boxOf("spo2", "alarms", "spo2.high", 2);
    expect([x, width, height]).toEqual([46, 158, 58]);
    expect(y).toBe(381);
    expect(boxOf("spo2", "alarms", "spo2Critical.high", 2)[0]).toBe(244);
    expect(boxOf("spo2", "alarms", "prSpo2.high", 2)[0]).toBe(442);
    expect(boxOf("spo2", "alarms", "spo2.low", 2)[1]).toBe(613);
    expect(boxOf("spo2", "alarms", "spo2.alarm", 2)[1]).toBe(691);
    expect(boxOf("spo2", "alarms", "scale.spo2", 2)).toEqual([46, 458, 158, 150]);
    expect(texts(control(view, "spo2.high"), "spinner-value")).toEqual(["OFF"]);
    expect(texts(control(view, "spo2.low"), "spinner-value")).toEqual(["90"]);
    expect(texts(control(view, "spo2.alarm"), "list-value")).toEqual(["Alarm On"]);
    expect(texts(control(view, "spo2Critical.alarm"), "list-value")).toEqual([
      "Critical Alarm",
      "On",
    ]);
  });

  it("B8-ALM-182 the scale shows 100 at the top and 30 at the bottom with the unit %, and a marker in the parameter colour at the displayed value; PR shows 240 to 30 /min", () => {
    const view = renderPanel({ menu: "spo2", events: [SPO2_TAB], displayed: PATIENT });
    const scale = control(view, "scale.spo2");
    expect([
      texts(scale, "scale-max")[0],
      texts(scale, "scale-min")[0],
      texts(scale, "scale-unit")[0],
    ]).toEqual(["100", "30", "%"]);
    const marker = one(scale, "[data-testid='scale-marker']");
    const track = rectOf(one(scale, "[data-testid='scale-track']"));
    const [, top = 0, , height = 0] = track;
    expect(Number(marker.getAttribute("y"))).toBe(
      Math.round(top + height * (1 - (97 - 30) / 70) - 1.5),
    );
    expect(marker.getAttribute("fill")).toBe(SCREEN_THEME.spo2);
    const prOn = renderPanel({
      menu: "spo2",
      events: [SPO2_TAB],
      displayed: PATIENT,
      settings: withLimitSetting(monitorB8FactoryProfile, "prSpo2", { enabled: true }),
    });
    const pr = control(prOn, "scale.prSpo2");
    expect([
      texts(pr, "scale-max")[0],
      texts(pr, "scale-min")[0],
      texts(pr, "scale-unit")[0],
    ]).toEqual(["240", "30", "/min"]);
    expect(one(pr, "[data-testid='scale-marker']").getAttribute("fill")).toBe(SCREEN_THEME.spo2);
    const none = renderPanel({ menu: "spo2", events: [SPO2_TAB] });
    expect(all(none, "[data-testid='scale-marker']")).toHaveLength(0);
  });

  it("B8-ALM-182 an alarm that is off greys its column: the heading, the numbers of the scale, the marker and the spinners are in textDisabled, the spinners have the 1 px disabled outline, the list stays normal and the other columns are not grey", () => {
    const view = renderPanel({
      menu: "spo2",
      events: [SPO2_TAB],
      displayed: PATIENT,
      settings: withLimitSetting(monitorB8FactoryProfile, "spo2", { enabled: false }),
    });
    const fills = (id: string, selector: string): readonly (string | null)[] =>
      all(control(view, id), selector).map((entry) => entry.getAttribute("fill"));
    expect(fills("heading.spo2", "text")).toEqual([SCREEN_THEME.textDisabled]);
    expect(fills("scale.spo2", "text")).toEqual([
      SCREEN_THEME.textDisabled,
      SCREEN_THEME.textDisabled,
      SCREEN_THEME.textDisabled,
    ]);
    expect(fills("scale.spo2", "[data-testid='scale-marker']")).toEqual([
      SCREEN_THEME.textDisabled,
    ]);
    expect(fills("spo2.high", "[data-testid='spinner-value']")).toEqual([
      SCREEN_THEME.textDisabled,
    ]);
    expect(
      control(view, "spo2.high").querySelector("rect[stroke-width='1']")?.getAttribute("stroke"),
    ).toBe(SCREEN_THEME.buttonFill);
    expect(texts(control(view, "spo2.alarm"), "list-value")).toEqual(["Alarm Off"]);
    expect(control(view, "spo2.alarm").getAttribute("data-enabled")).toBe("true");
    expect(fills("heading.spo2Critical", "text")).toEqual([SCREEN_THEME.menuText]);
    expect(fills("scale.spo2Critical", "[data-testid='scale-marker']")).toEqual([
      SCREEN_THEME.spo2,
    ]);
  });

  it("B8-ALM-182 a displayed value of 0 is a displayed value: EtCO2 0 and RR 0 put the markers at the bottom of their scales, and dashes leave none", () => {
    const view = renderPanel({
      menu: "co2",
      events: [SPO2_TAB],
      displayed: { ...NO_DISPLAYED_VALUES, etco2: 0, rr: 0 },
    });
    for (const id of ["scale.etco2", "scale.rrCo2"]) {
      const scale = control(view, id);
      const track = rectOf(one(scale, "[data-testid='scale-track']"));
      expect(Number(one(scale, "[data-testid='scale-marker']").getAttribute("y")), id).toBe(
        Math.round((track[1] ?? 0) + (track[3] ?? 0) - 1.5),
      );
    }
    const dashes = renderPanel({ menu: "co2", events: [SPO2_TAB] });
    expect(all(dashes, "[data-testid='scale-marker']")).toHaveLength(0);
  });

  it("B8-ALM-183 the NIBP columns Sys, Mean and Dia with the scale 250 to 10 mmHg and the marker of each displayed value", () => {
    const nibp = renderPanel({ menu: "nibp", events: [SPO2_TAB], displayed: PATIENT });
    expect(
      ["scale.nibpSys", "scale.nibpMean", "scale.nibpDia"].map(
        (id) => texts(control(nibp, id), "scale-max")[0],
      ),
    ).toEqual(["250", "250", "250"]);
    expect(
      ["scale.nibpSys", "scale.nibpMean", "scale.nibpDia"].map((id) =>
        one(control(nibp, id), "[data-testid='scale-marker']").getAttribute("fill"),
      ),
    ).toEqual([SCREEN_THEME.nibp, SCREEN_THEME.nibp, SCREEN_THEME.nibp]);
  });

  it("B8-ALM-185 OQ-1482 the temperature column shows the scale 45.0 to 25.0 and the limits with one decimal", () => {
    const temp = renderPanel({ menu: "temperature", events: [SPO2_TAB], displayed: PATIENT });
    const scale = control(temp, "scale.t1");
    expect([
      texts(scale, "scale-max")[0],
      texts(scale, "scale-min")[0],
      texts(scale, "scale-unit")[0],
    ]).toEqual(["45.0", "25.0", "°C"]);
    expect(texts(control(temp, "t1.high"), "spinner-value")).toEqual(["39.0"]);
    expect(texts(control(temp, "t1.low"), "spinner-value")).toEqual(["36.0"]);
  });

  it("B8-ALM-184 the CO2 tab has the third column with the heading Apnea (CO2) and its list, without a spinner or a scale", () => {
    const view = renderPanel({ menu: "co2", events: [SPO2_TAB], displayed: PATIENT });
    expect(texts(control(view, "heading.apneaCo2"), "alarm-text")).toEqual(["Apnea (CO2)"]);
    expect(texts(control(view, "apneaCo2.alarm"), "list-value")).toEqual(["Alarm On"]);
    const off = renderPanel({ menu: "co2", events: [SPO2_TAB], scene: { apneaAlarmOn: false } });
    expect(texts(control(off, "apneaCo2.alarm"), "list-value")).toEqual(["Alarm Off"]);
    expect(all(view, "[data-id='scale.apneaCo2'], [data-id='apneaCo2.high']")).toHaveLength(0);
  });
});

describe("MonitorB8 HR/PR Alarms: the table (B8-ALM-180, B8-ALM-181, OQ-1483)", () => {
  const TAB = { type: "panel.tab", level: "tab", id: "hrPrAlarms" } as const;

  it("B8-ALM-180 OQ-1483 the headings and the three rows: the names of the rows in up to two lines, the displayed rate or --- in Value /min, the spinners 110 x 58 px and the Alarm on boxes in the last column", () => {
    const view = renderPanel({ menu: "ecg", events: [TAB], displayed: PATIENT });
    expect(
      ["heading.source", "heading.value", "heading.high", "heading.low", "heading.on"].map((id) =>
        texts(control(view, id), "alarm-text").join(" "),
      ),
    ).toEqual(["Source", "Value /min", "High", "Low", "Alarm on"]);
    expect(
      ["name.hr", "name.hrCritical", "name.prSpo2"].map((id) =>
        texts(control(view, id), "alarm-text"),
      ),
    ).toEqual([["HR(ECG)", "Tachy/Brady"], ["Critical", "Tachy/Brady"], ["PR(SpO2)"]]);
    expect(
      ["value.hr", "value.hrCritical", "value.prSpo2"].map((id) =>
        texts(control(view, id), "alarm-text"),
      ),
    ).toEqual([["80"], ["80"], ["70"]]);
    const dashes = renderPanel({ menu: "ecg", events: [TAB] });
    expect(
      ["value.hr", "value.prSpo2"].map((id) => texts(control(dashes, id), "alarm-text")),
    ).toEqual([["---"], ["---"]]);
    expect(boxOf("ecg", "hrPrAlarms", "hr.high", 2)).toEqual([304, 381, 110, 58]);
    expect(boxOf("ecg", "hrPrAlarms", "hr.low", 2)).toEqual([420, 381, 110, 58]);
    expect(boxOf("ecg", "hrPrAlarms", "hr.on", 2)).toEqual([536, 381, 97, 58]);
    expect(boxOf("ecg", "hrPrAlarms", "prSpo2.on", 2)).toEqual([536, 536, 97, 58]);
    expect(texts(control(view, "hr.high"), "spinner-value")).toEqual(["150"]);
    expect(control(view, "hr.on").querySelectorAll("[data-testid='mark-tick']")).toHaveLength(1);
    expect(control(view, "prSpo2.on").querySelectorAll("[data-testid='mark-tick']")).toHaveLength(
      0,
    );
  });

  it("B8-ALM-181 the row of the control that has the focus is highlighted with a band in tabSelected over the whole table width; the other rows have none", () => {
    const view = renderPanel({ menu: "ecg", events: [TAB], focus: "panel.control.hrCritical.low" });
    const bands = all(view, "[data-testid='row-band']");
    expect(bands).toHaveLength(1);
    const [x, y, width, height] = rectOf(nth(bands, 0));
    expect([x, y, width, height]).toEqual([12, 458, 621, 58]);
    expect(nth(bands, 0).getAttribute("fill")).toBe(SCREEN_THEME.tabSelected);
    expect(
      all(renderPanel({ menu: "ecg", events: [TAB] }), "[data-testid='row-band']"),
    ).toHaveLength(0);
    const hr = renderPanel({ menu: "ecg", events: [TAB], focus: "panel.control.hr.on" });
    expect(rectOf(nth(all(hr, "[data-testid='row-band']"), 0)).slice(0, 2)).toEqual([12, 381]);
  });

  it("B8-ALM-181 a row whose alarm is off shows its limits in grey: the name, the value and the spinners are textDisabled and the box is unticked", () => {
    const view = renderPanel({
      menu: "ecg",
      events: [TAB],
      displayed: PATIENT,
      settings: withLimitSetting(monitorB8FactoryProfile, "prSpo2", { enabled: false }),
    });
    expect(limitSettingOf(monitorB8FactoryProfile, "prSpo2").enabled).toBe(false);
    const off = renderPanel({
      menu: "ecg",
      events: [TAB],
      displayed: PATIENT,
      settings: withLimitSetting(monitorB8FactoryProfile, "hr", { enabled: false }),
    });
    const fills = (root: Element, selector: string): readonly (string | null)[] =>
      all(root, selector).map((entry) => entry.getAttribute("fill"));
    expect(fills(control(off, "hr.high"), "[data-testid='spinner-value']")).toEqual([
      SCREEN_THEME.textDisabled,
    ]);
    expect(fills(control(off, "name.hr"), "text")).toEqual([
      SCREEN_THEME.textDisabled,
      SCREEN_THEME.textDisabled,
    ]);
    expect(fills(control(off, "value.hr"), "text")).toEqual([SCREEN_THEME.textDisabled]);
    expect(control(off, "hr.on").querySelectorAll("[data-testid='mark-tick']")).toHaveLength(0);
    expect(fills(control(off, "hrCritical.high"), "[data-testid='spinner-value']")).toEqual([
      SCREEN_THEME.menuText,
    ]);
    expect(fills(control(view, "hr.high"), "[data-testid='spinner-value']")).toEqual([
      SCREEN_THEME.menuText,
    ]);
  });

  it("B8-ALM-180 the labels of the tab, the table and the buttons are translated: Czech and Ukrainian show their own words", () => {
    for (const locale of ["cs", "uk"]) {
      const view = renderPanel({ menu: "ecg", events: [TAB], locale });
      expect(texts(control(view, "heading.source"), "alarm-text")[0]).not.toBe("Source");
      expect(texts(control(view, "heading.on"), "alarm-text")[0]).not.toBe("Alarm on");
      expect(control(view, "delaysInfo").textContent).not.toBe("Delays Info");
    }
  });
});
