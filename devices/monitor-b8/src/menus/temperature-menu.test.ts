import { afterEach, describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { catalogueText } from "../catalogue.test-support.js";
import { windowsOf } from "../screen/windows.js";
import {
  choiceTexts,
  controlOf,
  noticeShown,
  openMenuOf,
  pageControls,
  pick,
  stopMenuRigs,
  valueOf,
} from "./menu-rig.test-support.js";
import { TEMPERATURE_MENU } from "./temperature-menu.js";

afterEach(stopMenuRigs);

describe("MonitorB8 temperature menu", () => {
  it("B8-TMP-006 a touch on the temperature window opens Temperature at the submenu tab T1 and the tab Setup", () => {
    const rig = openMenuOf("temp");
    expect(rig.snapshot().context.panel).toMatchObject({
      menu: "temperature",
      submenu: "t1",
      tab: "setup",
    });
    expect(catalogueText("en", TEMPERATURE_MENU.titleKey)).toBe("Temperature");
    expect(
      TEMPERATURE_MENU.submenus.map((submenu) => catalogueText("en", submenu.labelKey)),
    ).toEqual(["T1", "T2"]);
    expect(
      TEMPERATURE_MENU.submenus[0]?.tabs.map((tab) => [
        catalogueText("en", tab.labelKey),
        tab.enabled,
      ]),
    ).toEqual([
      ["Setup", true],
      ["Alarms", true],
    ]);
  });

  it("B8-TMP-006 OQ-1436 Setup has Measurement with On and Off and the list Label", () => {
    const rig = openMenuOf("temp");
    expect(pageControls(rig).map((control) => [control.id, control.kind])).toEqual([
      ["measurementOn", "radio"],
      ["measurementOff", "radio"],
      ["label", "list"],
    ]);
    expect(rig.snapshot().context.focus).toBe("panel.control.measurementOn");
  });

  it("B8-TMP-005 Measurement Off and On change the setting at once", () => {
    const rig = openMenuOf("temp");
    expect(valueOf(rig, "measurement")).toBe(0);
    rig.send({ type: "panel.activate", control: "measurementOff" });
    expect(rig.snapshot().context.settings.temperature.measurement).toBe(false);
    expect(valueOf(rig, "measurement")).toBe(1);
    rig.send({ type: "panel.activate", control: "measurementOn" });
    expect(rig.snapshot().context.settings.temperature.measurement).toBe(true);
  });

  it("B8-TMP-007 Label lists the thirteen sites and a choice renames the window at once", () => {
    const rig = openMenuOf("temp");
    expect(choiceTexts(rig, "label")).toEqual([
      "T1",
      "Eso",
      "Naso",
      "Tymp",
      "Rect",
      "Axil",
      "Skin",
      "AirW",
      "Room",
      "Myo",
      "Core",
      "Surf",
      "Blad",
    ]);
    expect(controlOf(rig, "label").kind).toBe("list");
    pick(rig, "label", 5);
    const { settings } = rig.snapshot().context;
    expect(settings.temperature.label).toBe("Axil");
    expect(
      windowsOf(settings, createTranslator({ locale: "en", catalogues })).find(
        (view) => view.id === "temp",
      )?.label,
    ).toBe("Axil");
  });

  it("B8-TMP-006 B8-ALM-185 the submenu tab T2 shows the notice; the tab Alarms is selectable and shows its page", () => {
    const rig = openMenuOf("temp");
    rig.send({ type: "panel.tab", level: "submenu", id: "t2" });
    expect(noticeShown(rig)).toBe(true);
    expect(rig.snapshot().context.panel).toMatchObject({ submenu: "t1", tab: "setup" });
    const other = openMenuOf("temp");
    other.send({ type: "panel.tab", level: "tab", id: "alarms" });
    expect(noticeShown(other)).toBe(false);
    expect(other.snapshot().context.panel).toMatchObject({ tab: "alarms" });
  });
});
