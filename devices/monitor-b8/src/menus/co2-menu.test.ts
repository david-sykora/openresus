import { afterEach, describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";
import { CO2_MENU } from "./co2-menu.js";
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

afterEach(stopMenuRigs);

describe("MonitorB8 CO2 menu", () => {
  it("B8-CO2-014 a touch on the CO2 window opens Airway Gas at the one submenu tab CO2 and the tab Setup, with the focus on Scale", () => {
    const rig = openMenuOf("co2");
    expect(rig.snapshot().context.panel).toMatchObject({
      menu: "co2",
      submenu: "co2",
      tab: "setup",
    });
    expect(catalogueText("en", CO2_MENU.titleKey)).toBe("Airway Gas");
    expect(CO2_MENU.submenus.map((submenu) => catalogueText("en", submenu.labelKey))).toEqual([
      "CO2",
    ]);
    expect(
      CO2_MENU.submenus[0]?.tabs.map((tab) => [catalogueText("en", tab.labelKey), tab.enabled]),
    ).toEqual([
      ["Setup", true],
      ["Alarms", true],
    ]);
    expect(rig.snapshot().context.focus).toBe("panel.control.scale");
  });

  it("B8-CO2-014 Setup has Scale, CO2 Sweep Speed, Show with EtCO2, FiO2 level and N2O level as drop-down lists", () => {
    const rig = openMenuOf("co2");
    expect(pageControls(rig).map((control) => [control.id, control.kind, control.row])).toEqual([
      ["scale", "list", 0],
      ["co2SweepSpeed", "list", 1],
      ["showWithEtco2", "list", 2],
      ["fio2Level", "list", 3],
      ["n2oLevel", "list", 4],
    ]);
  });

  it("B8-CO2-006 B8-CO2-015 Scale lists 0 - 50, 0 - 75 and 0 - 100 mmHg and applies at once", () => {
    const rig = openMenuOf("co2");
    expect(choiceTexts(rig, "scale")).toEqual(["0 - 50", "0 - 75", "0 - 100"]);
    expect(valueOf(rig, "scale")).toBe(0);
    pick(rig, "scale", 2);
    expect(rig.snapshot().context.settings.co2.scaleMaxMmHg).toBe(100);
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "co2", mode: "panel" });
  });

  it("B8-CO2-007 B8-CO2-015 CO2 Sweep Speed lists 0.625, 6.25, 12.5, 25 and 50 mm/s and applies at once", () => {
    const rig = openMenuOf("co2");
    expect(choiceTexts(rig, "co2SweepSpeed")).toEqual([
      "0.625 mm/s",
      "6.25 mm/s",
      "12.5 mm/s",
      "25 mm/s",
      "50 mm/s",
    ]);
    expect(valueOf(rig, "co2SweepSpeed")).toBe(1);
    pick(rig, "co2SweepSpeed", 0);
    expect(rig.snapshot().context.settings.co2.sweepSpeedMmPerS).toBe(0.625);
  });

  it("B8-CO2-013 the unit is always mmHg: no list offers % or kPa", () => {
    const rig = openMenuOf("co2");
    const texts = pageControls(rig).flatMap((control) =>
      control.kind === "list" ? choiceTexts(rig, control.id) : [],
    );
    expect(texts.join("|")).not.toMatch(/%|kPa/u);
  });

  it("B8-CO2-015 Show with EtCO2 lists FiCO2 and FiO2; FiO2 shows the notice and FiCO2 stays", () => {
    const rig = openMenuOf("co2");
    expect(choiceTexts(rig, "showWithEtco2")).toEqual(["FiCO2", "FiO2"]);
    pick(rig, "showWithEtco2", 1);
    expect(noticeShown(rig)).toBe(true);
    expect(valueOf(rig, "showWithEtco2")).toBe(0);
  });

  it.each(["fio2Level", "n2oLevel"])(
    "B8-CO2-015 OQ-1436 %s shows the notice when touched and its list does not open",
    (id) => {
      const rig = openMenuOf("co2");
      rig.send({ type: "panel.activate", control: id });
      expect(noticeShown(rig)).toBe(true);
      expect(rig.snapshot().context.panel).toMatchObject({ mode: "panel" });
      expect(controlOf(rig, id)).toMatchObject({ notice: true, choices: [] });
    },
  );

  it("B8-CO2-015 B8-ALM-184 the tab Alarms is selectable and shows its page without a notice", () => {
    const rig = openMenuOf("co2");
    rig.send({ type: "panel.tab", level: "tab", id: "alarms" });
    expect(noticeShown(rig)).toBe(false);
    expect(rig.snapshot().context.panel).toMatchObject({ tab: "alarms" });
  });
});
