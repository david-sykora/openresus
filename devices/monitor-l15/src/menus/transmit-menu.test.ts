import { describe, expect, it } from "vitest";

import { currentLevel, highlightedItem } from "@openresus/device-sdk";
import type { MenuEvent } from "@openresus/device-sdk";

import { openMenu, stepMenuWithSelections } from "./menu-engine.js";
import {
  TRANSMIT_REPORT_ORDER,
  transmitMenuState,
  transmitReportOf,
  transmitSelectionOf,
  transmitSendBlocked,
} from "./transmit-menu.js";

import type { AreaMenuContext, OpenMenu } from "./menu-engine.js";
import type { TransmitMenuValues } from "./transmit-menu.js";

const SITES: TransmitMenuValues = {
  report: "twelveLead",
  site: "Cardiac centre",
  sites: ["Cardiac centre", "Dispatch"],
  twelveLeadAvailable: true,
};

function opened(values: TransmitMenuValues): OpenMenu {
  const areas: AreaMenuContext = {
    qrsVolume: 0,
    spo2: { parameter: "spo2", volume: 0, sensitivity: "normal", averagingS: 8 },
    co2Scale: "autoscale",
    nibp: { interval: "off", initialPressureMmHg: 160 },
    channel: "channel2",
    channelSource: "none",
    transmit: values,
  };
  return openMenu("transmit", undefined, areas);
}

function step(menu: OpenMenu, event: MenuEvent): ReturnType<typeof stepMenuWithSelections> {
  return stepMenuWithSelections(menu, event);
}

function rowIdOf(menu: OpenMenu | undefined): string | undefined {
  return menu?.kind === "defined" ? highlightedItem(menu.state)?.id : undefined;
}

function turned(menu: OpenMenu, detents: number): OpenMenu {
  let next = menu;
  for (let index = 0; index < detents; index += 1) {
    const result = step(next, { type: "rotate", delta: 1 }).menu;
    if (result === undefined) {
      throw new Error("the menu closed");
    }
    next = result;
  }
  return next;
}

describe("the Transmit menu (SC-160, L15-REP-020)", () => {
  it("L15-REP-020 rows are Send, Report, Site and Cancel..., opened on Send", () => {
    const menu = opened(SITES);
    expect(menu.kind).toBe("defined");
    if (menu.kind !== "defined") {
      return;
    }
    expect(currentLevel(menu.state).menu.items.map((item) => item.id)).toEqual([
      "send",
      "report",
      "site",
      "cancel",
    ]);
    expect(rowIdOf(menu)).toBe("send");
  });

  it("L15-REP-020 the Report row offers 12-Lead and Event Summary only", () => {
    expect(TRANSMIT_REPORT_ORDER).toEqual(["twelveLead", "eventSummary"]);
    const state = transmitMenuState(SITES);
    const report = currentLevel(state).menu.items.find((item) => item.id === "report");
    expect(
      report?.kind === "valueChoice" ? report.choices.map((choice) => choice.value) : [],
    ).toEqual(["twelveLead", "eventSummary"]);
  });

  it("L15-REP-020 the Site row offers the sites of the profile with the site in force selected", () => {
    const state = transmitMenuState({ ...SITES, site: "Dispatch" });
    const site = currentLevel(state).menu.items.find((item) => item.id === "site");
    expect(site?.kind === "valueChoice" ? site.choices.map((choice) => choice.value) : []).toEqual([
      "Cardiac centre",
      "Dispatch",
    ]);
    expect(site?.kind === "valueChoice" ? site.initialValue : undefined).toBe("Dispatch");
  });

  it("L15-REP-020 OQ-381 without sites the Site row is greyed and cannot be highlighted", () => {
    const menu = opened({ ...SITES, site: undefined, sites: [] });
    expect(rowIdOf(menu)).toBe("send");
    const down = turned(menu, 1);
    expect(rowIdOf(down)).toBe("report");
    expect(rowIdOf(turned(down, 1))).toBe("cancel");
  });

  it("L15-REP-020 TX11 a choice of the Report row is reported as a selection", () => {
    const menu = turned(opened(SITES), 1);
    const open = step(menu, { type: "press" }).menu;
    expect(open).toBeDefined();
    const moved = step(open ?? menu, { type: "rotate", delta: 1 }).menu;
    const result = step(moved ?? menu, { type: "press" });
    expect(result.selections).toEqual([
      { area: "transmit", selection: { row: "report", report: "eventSummary" } },
    ]);
    expect(result.menu).toBeDefined();
    expect(
      transmitReportOf(
        result.menu?.kind === "defined" ? result.menu.state : transmitMenuState(SITES),
      ),
    ).toBe("eventSummary");
  });

  it("L15-REP-021 TX03 Send is reported as a selection and closes the menu", () => {
    const result = step(opened(SITES), { type: "press" });
    expect(result.selections).toEqual([{ area: "transmit", selection: { row: "send" } }]);
    expect(result.menu).toBeUndefined();
  });

  it("L15-REP-022 TX09 Cancel... is reported as a selection and closes the menu", () => {
    const result = step(turned(opened(SITES), 3), { type: "press" });
    expect(result.selections).toEqual([{ area: "transmit", selection: { row: "cancel" } }]);
    expect(result.menu).toBeUndefined();
  });

  it("L15-REP-021 OQ-379 Send does nothing for the 12-lead without an acquired 12-lead", () => {
    const menu = opened({ ...SITES, twelveLeadAvailable: false });
    const result = step(menu, { type: "press" });
    expect(result.selections).toEqual([]);
    expect(result.menu).toBe(menu);
  });

  it("L15-REP-021 OQ-379 Send is blocked only for the 12-lead without a 12-lead", () => {
    const state = transmitMenuState(SITES);
    expect(transmitSendBlocked(state, true)).toBe(false);
    expect(transmitSendBlocked(state, false)).toBe(true);
    const summary = transmitMenuState({ ...SITES, report: "eventSummary" });
    expect(transmitSendBlocked(summary, false)).toBe(false);
  });

  it("L15-REP-020 reads what a select intent of each row says and refuses other values", () => {
    expect(transmitSelectionOf("send", undefined)).toEqual({ row: "send" });
    expect(transmitSelectionOf("cancel", undefined)).toEqual({ row: "cancel" });
    expect(transmitSelectionOf("report", "eventSummary")).toEqual({
      row: "report",
      report: "eventSummary",
    });
    expect(transmitSelectionOf("report", "snapshot")).toBeUndefined();
    expect(transmitSelectionOf("site", "Dispatch")).toEqual({ row: "site", site: "Dispatch" });
    expect(transmitSelectionOf("site", "")).toBeUndefined();
    expect(transmitSelectionOf("site", 3)).toBeUndefined();
    expect(transmitSelectionOf("other", "x")).toBeUndefined();
  });

  it("L15-REP-020 HOME closes the menu", () => {
    expect(step(opened(SITES), { type: "home" }).menu).toBeUndefined();
  });
});
