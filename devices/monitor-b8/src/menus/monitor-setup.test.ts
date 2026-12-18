import { describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";
import {
  EXIT,
  KEYS,
  PLACES,
  controlAt,
  focusOf,
  messageKeys,
  startOn,
  tabAt,
  touch,
} from "../machine/panel.test-support.js";
import { controlBox } from "../screen/panel-layout.js";
import { MONITOR_SETUP_MENU } from "./monitor-setup.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ControlDefinition } from "./menu-definition.js";

/** A button of the menu as 11 lists it: the id, the column, the row, the label with its line break and the requirement of its leaf. */
interface Leaf {
  readonly id: string;
  readonly x: number;
  readonly row: number;
  readonly label: string;
  readonly requirement: string;
}

/** The leaves of `Main Setup` (B8-OPT-021, B8-OPT-030 to B8-OPT-038). */
const MAIN_LEAVES: readonly Leaf[] = [
  {
    id: "screenSetup",
    x: 72,
    row: 0,
    label: "Screen Setup",
    requirement: "B8-OPT-030 B8-SCR-013 B8-SET-033",
  },
  { id: "colors", x: 72, row: 1, label: "Colors", requirement: "B8-OPT-031 B8-SET-031" },
  { id: "soundVolumes", x: 72, row: 2, label: "Sound\nVolumes", requirement: "B8-OPT-032" },
  { id: "parameterSetup", x: 72, row: 3, label: "Parameter\nSetup", requirement: "B8-OPT-033" },
  {
    id: "touchscreenOff",
    x: 72,
    row: 5,
    label: "Touchscreen\nOff",
    requirement: "B8-OPT-034 B8-CTL-028 B8-SET-032",
  },
  { id: "batteryStatus", x: 72, row: 6, label: "Battery Status", requirement: "B8-OPT-035" },
  {
    id: "admitDischarge",
    x: 372,
    row: 0,
    label: "Admit/\nDischarge",
    requirement: "B8-OPT-036 B8-SET-036",
  },
  { id: "standby", x: 372, row: 1, label: "Standby", requirement: "B8-OPT-037 B8-PWR-060" },
  { id: "printing", x: 372, row: 2, label: "Printing", requirement: "B8-OPT-038" },
];

/** The leaves of `Defaults & Service` (B8-OPT-023, B8-OPT-039 to B8-OPT-042). */
const SERVICE_LEAVES: readonly Leaf[] = [
  {
    id: "defaultSetup",
    x: 72,
    row: 0,
    label: "Default Setup",
    requirement: "B8-OPT-039 B8-SET-035",
  },
  {
    id: "ipCalibration",
    x: 72,
    row: 1,
    label: "IP Calibration",
    requirement: "B8-OPT-040 B8-SET-035",
  },
  {
    id: "serviceCalibrations",
    x: 72,
    row: 2,
    label: "Service Calibrations",
    requirement: "B8-OPT-041 B8-SET-035",
  },
  { id: "service", x: 72, row: 3, label: "Service", requirement: "B8-OPT-042 B8-SET-035" },
];

function leavesOf(tab: string): readonly ControlDefinition[] {
  return MONITOR_SETUP_MENU.tabs.find((entry) => entry.id === tab)?.controls ?? [];
}

function openMonitorSetup(): MachineRig {
  const rig = startOn();
  touch(rig, KEYS.monitorSetup);
  return rig;
}

/** The English label of a button control; `undefined` for anything else. */
function textOfButton(control: ControlDefinition | undefined): string | undefined {
  return control?.kind === "button" && control.labelKey !== undefined
    ? catalogueText("en", control.labelKey)
    : undefined;
}

describe("MonitorB8 Monitor Setup menu", () => {
  it("B8-OPT-020 the menu has the title Monitor Setup and the tabs Main/Setup and Defaults/& Service, and opens on Main Setup with the focus on Screen Setup", () => {
    const rig = openMonitorSetup();
    expect(catalogueText("en", MONITOR_SETUP_MENU.titleKey)).toBe("Monitor Setup");
    expect(
      MONITOR_SETUP_MENU.tabs.map((tab) => [tab.id, catalogueText("en", tab.labelKey)]),
    ).toEqual([
      ["mainSetup", "Main\nSetup"],
      ["defaultsService", "Defaults\n& Service"],
    ]);
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "monitorSetup", tab: "mainSetup" });
    expect(focusOf(rig)).toBe("panel.control.screenSetup");
  });

  it("B8-OPT-021 OQ-1323 OQ-1433 Main Setup holds the nine buttons in their cells: the left column x 72 in rows 0 to 3, 5 and 6 (row 4 empty), the right column x 372 in rows 0 to 2, all with the chevron, the person icon only on Admit/ Discharge", () => {
    const controls = leavesOf("mainSetup");
    expect(controls.map((control) => [control.id, control.x, control.row])).toEqual(
      MAIN_LEAVES.map((leaf) => [leaf.id, leaf.x, leaf.row]),
    );
    for (const control of controls) {
      expect(control.kind).toBe("button");
      expect(control.kind === "button" && control.chevron).toBe(true);
      expect(control.enabled).toBe(true);
    }
    expect(
      controls.flatMap((control) =>
        control.kind === "button" && control.icon !== undefined ? [control.id] : [],
      ),
    ).toEqual(["admitDischarge"]);
    for (const leaf of MAIN_LEAVES) {
      const control = controls.find((entry) => entry.id === leaf.id);
      expect(textOfButton(control)).toBe(leaf.label);
    }
  });

  it("B8-OPT-021 B8-SCR-071 the buttons are 158 x 58 px at the row tops of a page with one row of tabs: x 72..229 and x 372..529, y 222, 300, 377, 455, 532, 610, 687", () => {
    const boxes = leavesOf("mainSetup").map((control) => controlBox(control, 1));
    expect(boxes.map((box) => [box.left, box.top, box.width, box.height])).toEqual([
      [72, 222, 158, 58],
      [72, 300, 158, 58],
      [72, 377, 158, 58],
      [72, 455, 158, 58],
      [72, 610, 158, 58],
      [72, 687, 158, 58],
      [372, 222, 158, 58],
      [372, 300, 158, 58],
      [372, 377, 158, 58],
    ]);
  });

  for (const leaf of MAIN_LEAVES) {
    it(`${leaf.requirement} B8-OPT-022 a release on ${leaf.id} shows the notice; the panel stays open with the focus on the button and no submenu opens`, () => {
      const rig = openMonitorSetup();
      touch(rig, controlAt(leaf.x, leaf.row));
      expect(messageKeys(rig)).toEqual(["notImplemented"]);
      expect(rig.snapshot().context.panel).toMatchObject({
        menu: "monitorSetup",
        tab: "mainSetup",
        parent: undefined,
        mode: "panel",
      });
      expect(focusOf(rig)).toBe(`panel.control.${leaf.id}`);
    });
  }

  it("B8-OPT-021 row 4 of the left column is empty: a touch there has no effect", () => {
    const rig = openMonitorSetup();
    touch(rig, controlAt(72, 4));
    expect(messageKeys(rig)).toEqual([]);
    expect(focusOf(rig)).toBe("panel.control.screenSetup");
  });

  it("B8-OPT-023 the Defaults & Service tab holds four buttons with the chevron in the left column, rows 0 to 3, and no password entry", () => {
    const controls = leavesOf("defaultsService");
    expect(controls.map((control) => [control.id, control.x, control.row])).toEqual(
      SERVICE_LEAVES.map((leaf) => [leaf.id, leaf.x, leaf.row]),
    );
    for (const leaf of SERVICE_LEAVES) {
      const control = controls.find((entry) => entry.id === leaf.id);
      expect(textOfButton(control)).toBe(leaf.label);
      expect(control?.kind === "button" && control.chevron).toBe(true);
    }
  });

  for (const leaf of SERVICE_LEAVES) {
    it(`${leaf.requirement} B8-OPT-023 a release on ${leaf.id} of Defaults & Service shows the notice and keeps the panel, the tab and the focus on the button; no password entry opens`, () => {
      const rig = openMonitorSetup();
      touch(rig, tabAt(1));
      expect(focusOf(rig)).toBe("panel.control.defaultSetup");
      touch(rig, controlAt(leaf.x, leaf.row));
      expect(messageKeys(rig)).toEqual(["notImplemented"]);
      expect(rig.snapshot().context.panel).toMatchObject({
        menu: "monitorSetup",
        tab: "defaultsService",
        parent: undefined,
      });
      expect(focusOf(rig)).toBe(`panel.control.${leaf.id}`);
    });
  }

  it("B8-OPT-024 B8-SCR-084 changing between the two tabs by touch shows each page and focuses its first button; Close, Home and another menu leave the menu as in 02", () => {
    const rig = openMonitorSetup();
    touch(rig, tabAt(1));
    expect(rig.snapshot().context.panel?.tab).toBe("defaultsService");
    touch(rig, tabAt(0));
    expect(rig.snapshot().context.panel?.tab).toBe("mainSetup");
    expect(focusOf(rig)).toBe("panel.control.screenSetup");
    touch(rig, EXIT);
    expect(rig.snapshot().context.panel).toBeUndefined();
    touch(rig, KEYS.monitorSetup);
    touch(rig, KEYS.home);
    expect(rig.snapshot().context.panel).toBeUndefined();
    touch(rig, KEYS.monitorSetup);
    touch(rig, KEYS.procedures);
    expect(rig.snapshot().context.panel?.menu).toBe("procedures");
  });

  it("B8-OPT-024 B8-SET-034 the menu changes no device state: the settings in force, the profile and the status stay and no action goes to the server", () => {
    const rig = openMonitorSetup();
    const before = rig.snapshot().context;
    rig.take();
    for (const leaf of [...MAIN_LEAVES]) {
      touch(rig, controlAt(leaf.x, leaf.row));
    }
    touch(rig, tabAt(1));
    for (const leaf of SERVICE_LEAVES) {
      touch(rig, controlAt(leaf.x, leaf.row));
    }
    touch(rig, EXIT);
    const after = rig.snapshot().context;
    expect(after.settings).toBe(before.settings);
    expect(after.profile).toBe(before.profile);
    expect(after.pending).toBe(before.pending);
    expect(rig.take().filter((effect) => effect.type === "sendAction")).toEqual([]);
  });

  it("B8-OPT-015 B8-SET-036 B8-OPT-036 the patient box and Admit/ Discharge both show the notice and no profile is selected on the monitor", () => {
    const rig = openMonitorSetup();
    const profile = rig.snapshot().context.profileId;
    touch(rig, PLACES.patientBox);
    expect(messageKeys(rig)).toEqual(["notImplemented"]);
    touch(rig, controlAt(372, 0));
    expect(messageKeys(rig)).toEqual(["notImplemented"]);
    expect(rig.snapshot().context.profileId).toBe(profile);
  });
});
