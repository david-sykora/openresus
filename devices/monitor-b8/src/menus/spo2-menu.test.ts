import { afterEach, describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";
import {
  controlOf,
  choiceTexts,
  noticeShown,
  openMenuOf,
  pageControls,
  pick,
  stopMenuRigs,
  valueOf,
} from "./menu-rig.test-support.js";
import { SPO2_MENU } from "./spo2-menu.js";

afterEach(stopMenuRigs);

describe("MonitorB8 SpO2 menu", () => {
  it("B8-SPO-020 a touch on the SpO2 window opens the menu SpO2 at the submenu tab SpO2 and the tab Setup", () => {
    const rig = openMenuOf("spo2");
    expect(rig.snapshot().context.panel).toMatchObject({
      menu: "spo2",
      submenu: "spo2",
      tab: "setup",
    });
    expect(catalogueText("en", SPO2_MENU.titleKey)).toBe("SpO2");
    expect(SPO2_MENU.submenus.map((submenu) => catalogueText("en", submenu.labelKey))).toEqual([
      "SpO2",
      "SpO2(2)",
    ]);
    expect(
      SPO2_MENU.submenus[0]?.tabs.map((tab) => [catalogueText("en", tab.labelKey), tab.enabled]),
    ).toEqual([
      ["Setup", true],
      ["Alarms", true],
    ]);
  });

  it("B8-SPO-021 Setup has Size, Hemo Sweep Speed, Primary HR Source, Show Pulse Rate, Averaging and Sensitivity on the left, Beat Volume, Beat Source with the heart and Variable Beat Tone Source on the right, and the focus is on Size", () => {
    const rig = openMenuOf("spo2");
    const column = (x: number): readonly string[] =>
      pageControls(rig)
        .filter((control) => control.x === x)
        .toSorted((left, right) => left.row - right.row)
        .map((control) => control.id);
    expect(column(143)).toEqual([
      "size",
      "hemoSweepSpeed",
      "primaryHrSource",
      "showPulseRate",
      "averaging",
      "sensitivityNormal",
      "sensitivityMaximum",
    ]);
    expect(column(443)).toEqual(["beatVolume", "beatSource", "variableBeatToneSource"]);
    expect(rig.snapshot().context.focus).toBe("panel.control.size");
    expect(controlOf(rig, "beatSource")).toMatchObject({ symbol: "heart" });
    expect(controlOf(rig, "showPulseRate").kind).toBe("checkbox");
    expect(controlOf(rig, "sensitivityNormal")).toMatchObject({
      kind: "radio",
      group: "sensitivity",
      option: 0,
    });
    expect(controlOf(rig, "sensitivityMaximum")).toMatchObject({
      kind: "radio",
      group: "sensitivity",
      option: 1,
    });
  });

  it("B8-SPO-022 Size lists 1x, 2x, 4x and 8x, Primary HR Source lists AUTO, ECG and Pleth, and a choice applies at once", () => {
    const rig = openMenuOf("spo2");
    expect(choiceTexts(rig, "size")).toEqual(["1x", "2x", "4x", "8x"]);
    expect(choiceTexts(rig, "primaryHrSource")).toEqual(["AUTO", "ECG", "Pleth"]);
    expect(choiceTexts(rig, "hemoSweepSpeed")).toEqual([
      "6.25 mm/s",
      "12.5 mm/s",
      "25 mm/s",
      "50 mm/s",
    ]);
    pick(rig, "size", 3);
    pick(rig, "primaryHrSource", 2);
    pick(rig, "hemoSweepSpeed", 3);
    expect(rig.snapshot().context.settings).toMatchObject({
      spo2: { size: "8x" },
      ecg: { primaryHrSource: "pleth", hemoSweepSpeedMmPerS: 50 },
    });
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "spo2", mode: "panel" });
  });

  it("B8-SPO-023 Show Pulse Rate toggles the PR line at once", () => {
    const rig = openMenuOf("spo2");
    expect(valueOf(rig, "showPulseRate")).toBe(1);
    rig.send({ type: "panel.activate", control: "showPulseRate" });
    expect(rig.snapshot().context.settings.spo2.showPulseRate).toBe(false);
    expect(valueOf(rig, "showPulseRate")).toBe(0);
    rig.send({ type: "panel.activate", control: "showPulseRate" });
    expect(rig.snapshot().context.settings.spo2.showPulseRate).toBe(true);
  });

  it("B8-SPO-024 Averaging lists 2, 4, 8, 10, 12, 14 and 16 s and a choice applies", () => {
    const rig = openMenuOf("spo2");
    expect(choiceTexts(rig, "averaging")).toEqual([
      "2 s",
      "4 s",
      "8 s",
      "10 s",
      "12 s",
      "14 s",
      "16 s",
    ]);
    expect(valueOf(rig, "averaging")).toBe(2);
    pick(rig, "averaging", 6);
    expect(rig.snapshot().context.settings.spo2.averagingS).toBe(16);
  });

  it("B8-SPO-025 Sensitivity shows Normal selected and Maximum shows the notice, and Normal stays selected", () => {
    const rig = openMenuOf("spo2");
    expect(valueOf(rig, "sensitivity")).toBe(0);
    rig.send({ type: "panel.activate", control: "sensitivityMaximum" });
    expect(noticeShown(rig)).toBe(true);
    expect(valueOf(rig, "sensitivity")).toBe(0);
    rig.send({ type: "panel.activate", control: "sensitivityNormal" });
    expect(valueOf(rig, "sensitivity")).toBe(0);
  });

  it("B8-SPO-026 Beat Volume and Beat Source are the settings of the ECG menu with the controls of B8-ECG-053", () => {
    const rig = openMenuOf("spo2");
    rig.send({ type: "panel.step", control: "beatVolume", delta: 1 });
    pick(rig, "beatSource", 2);
    rig.send({ type: "panel.exit" });
    rig.send({ type: "window.open", window: "hr" });
    expect(valueOf(rig, "beatVolume")).toBe(1);
    expect(valueOf(rig, "beatSource")).toBe(2);
    expect(rig.snapshot().context.settings.ecg).toMatchObject({
      beatVolume: 1,
      beatSource: "pleth",
    });
  });

  it("B8-SPO-027 Variable Beat Tone Source lists SpO2, SpO2(2) and Off; SpO2(2) shows the notice and keeps the value", () => {
    const rig = openMenuOf("spo2");
    expect(choiceTexts(rig, "variableBeatToneSource")).toEqual(["SpO2", "SpO2(2)", "Off"]);
    expect(valueOf(rig, "variableBeatToneSource")).toBe(2);
    pick(rig, "variableBeatToneSource", 0);
    expect(rig.snapshot().context.settings.spo2.variableBeatToneSource).toBe("spo2");
    pick(rig, "variableBeatToneSource", 1);
    expect(noticeShown(rig)).toBe(true);
    expect(rig.snapshot().context.settings.spo2.variableBeatToneSource).toBe("spo2");
    pick(rig, "variableBeatToneSource", 2);
    expect(rig.snapshot().context.settings.spo2.variableBeatToneSource).toBe("off");
  });

  it("B8-SPO-028 B8-ALM-182 the submenu tab SpO2(2) shows the notice; the tab Alarms is selectable and shows its page", () => {
    const rig = openMenuOf("spo2");
    rig.send({ type: "panel.tab", level: "submenu", id: "spo2Second" });
    expect(noticeShown(rig)).toBe(true);
    expect(rig.snapshot().context.panel).toMatchObject({ submenu: "spo2", tab: "setup" });
    const other = openMenuOf("spo2");
    other.send({ type: "panel.tab", level: "tab", id: "alarms" });
    expect(noticeShown(other)).toBe(false);
    expect(other.snapshot().context.panel).toMatchObject({ tab: "alarms" });
  });
});
