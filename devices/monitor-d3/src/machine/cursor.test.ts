import { afterEach, describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import { focusBoxOf } from "../cursor/cursor-boxes.js";
import { DEVICE_TARGETS, homeIdOf, mainLayoutOf } from "../cursor/cursor-targets.js";
import { NO_THERAPY_FACTS } from "../therapy/therapy-facts.js";
import { createRig } from "./machine-rig.test-support.js";
import { categoryOf, noticeShown } from "./selectors.js";
import {
  cursorOf,
  cursorOrder,
  panelOf,
  press,
  profileWith,
  runningOn,
  tap,
  tones,
  turn,
} from "./ui.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device, registered for cleanup. */
function running(...args: Parameters<typeof runningOn>): MachineRig {
  const rig = runningOn(...args);
  rigs.push(rig);
  return rig;
}

describe("MonitorD3 cursor: focus order", () => {
  it("D3-SCR-061 MN01 Monitor: category, date and time, ECG1 lead, gain, filter, the blocks of the layout, wrapping at both ends", () => {
    const rig = running("monitor");
    expect(cursorOrder(rig)).toEqual([
      "category",
      "dateTime",
      "ecg1Lead",
      "ecg1Gain",
      "ecg1Filter",
      "ecgBlock",
      "spo2Block",
      "prBlock",
      "co2Block",
      "nibpBlock",
    ]);
    expect(cursorOf(rig)).toBe("category");
    turn(rig, -1);
    expect(cursorOf(rig)).toBe("nibpBlock");
    turn(rig, 1);
    expect(cursorOf(rig)).toBe("category");
  });

  it("D3-SCR-061 Monitor with a row that shows ECG2 (5-lead set): ECG2 lead and gain follow the ECG1 filter and come before the ecgBlock", () => {
    const rig = running("monitor", { leadSet: "fiveLead" });
    const order = cursorOrder(rig);
    expect(order.slice(2, 8)).toEqual([
      "ecg1Lead",
      "ecg1Gain",
      "ecg1Filter",
      "ecg2Lead",
      "ecg2Gain",
      "ecgBlock",
    ]);
  });

  it("D3-SCR-061 D3-ECG-031 Manual Defib: category, date and time, ECG1 lead, gain, ecgBlock, the auxiliary blocks; the filter is skipped while ECG1 is Pads", () => {
    const plain = running("manual");
    expect(cursorOrder(plain)).toEqual([
      "ecg1Lead",
      "ecg1Gain",
      "ecgBlock",
      "category",
      "dateTime",
    ]);
    const aux = running("manual", { monitorPara: "spo2" });
    expect(cursorOrder(aux)).toEqual([
      "ecg1Lead",
      "ecg1Gain",
      "ecgBlock",
      "spo2Block",
      "prBlock",
      "category",
      "dateTime",
    ]);
  });

  it("D3-SCR-061 AED: the category and the ECG1 gain only", () => {
    const rig = running("aed");
    expect(cursorOrder(rig)).toEqual(["ecg1Gain", "category"]);
  });

  it("D3-SCR-061 Pacer: category, date and time, ECG1 lead, gain, filter, the three pacer fields, ecgBlock and the blocks of wave 2", () => {
    const rig = running("pacer");
    expect(cursorOrder(rig)).toEqual([
      "pacerRate",
      "pacerOutput",
      "ecgBlock",
      "spo2Block",
      "prBlock",
      "category",
      "dateTime",
      "ecg1Lead",
      "ecg1Gain",
      "ecg1Filter",
      "pacerMode",
    ]);
  });

  it("D3-SCR-061 the order follows the layout: Pacer with a CO2 wave 2 has the co2Block, with an ECG2 wave 2 no block after ecgBlock", () => {
    const view = {
      mode: "pacer" as const,
      settings: createRig().snapshot().context.traineeSettings,
      profile: monitorD3FactoryProfile,
      dialog: undefined,
      nibpMeasuring: false,
      alarmsRunning: true,
      alarmsOff: false,
      therapy: NO_THERAPY_FACTS,
      pacer: undefined,
    };
    expect(DEVICE_TARGETS(view).map((target) => target.id)).toContain("spo2Block");
    const ecg2 = {
      ...view,
      settings: {
        ...view.settings,
        ecg: { ...view.settings.ecg, leadSet: "fiveLead" as const },
      },
    };
    expect(
      DEVICE_TARGETS(ecg2)
        .map((target) => target.id)
        .slice(-1),
    ).toEqual(["ecgBlock"]);
  });
});

describe("MonitorD3 cursor: home", () => {
  it.each([
    ["monitor", "category"],
    ["manual", "ecg1Lead"],
    ["aed", "ecg1Gain"],
    ["pacer", "pacerRate"],
  ] as const)("D3-SCR-062 D3-PWR-090 a switch-on into %s puts the cursor on %s", (mode, home) => {
    const rig = running(mode);
    expect(cursorOf(rig)).toBe(home);
    expect(homeIdOf(mode)).toBe(home);
  });

  it("D3-SCR-062 every mode entry takes the home of the new mode, whatever the cursor was on", () => {
    const rig = running("monitor");
    turn(rig, 3);
    expect(cursorOf(rig)).toBe("ecg1Gain");
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(cursorOf(rig)).toBe("ecg1Lead");
    turn(rig, 2);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(cursorOf(rig)).toBe("ecg1Gain");
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(cursorOf(rig)).toBe("pacerRate");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(cursorOf(rig)).toBe("category");
  });

  it("D3-SCR-062 D3-PWR-090 a new switch-on starts with the cursor home, and a cancelled switch-off into the same mode keeps the mission but takes the home", () => {
    const rig = running("monitor");
    turn(rig, 2);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.snapshot().context.focus).toBeUndefined();
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(cursorOf(rig)).toBe("category");
  });
});

describe("MonitorD3 cursor: focus boxes", () => {
  it("D3-SCR-060 the boxes: category x 4..72 y 1..21, date and time x 1..156 y 23..44, the ECG1 slots from row top + 2 to row top + 27", () => {
    const view = {
      mode: "monitor" as const,
      settings: createRig().snapshot().context.traineeSettings,
      profile: monitorD3FactoryProfile,
      dialog: undefined,
      nibpMeasuring: false,
      alarmsRunning: true,
      alarmsOff: false,
      therapy: NO_THERAPY_FACTS,
      pacer: undefined,
    };
    const layout = mainLayoutOf(view);
    expect(focusBoxOf("category", layout, undefined)).toEqual({
      left: 4,
      top: 1,
      right: 72,
      bottom: 21,
    });
    expect(focusBoxOf("dateTime", layout, undefined)).toEqual({
      left: 1,
      top: 23,
      right: 156,
      bottom: 44,
    });
    expect(focusBoxOf("ecg1Lead", layout, undefined)).toEqual({
      left: 2,
      top: 49,
      right: 73,
      bottom: 74,
    });
    expect(focusBoxOf("ecg1Gain", layout, undefined)).toEqual({
      left: 85,
      top: 49,
      right: 144,
      bottom: 74,
    });
    expect(focusBoxOf("ecg1Filter", layout, undefined)).toEqual({
      left: 180,
      top: 49,
      right: 259,
      bottom: 74,
    });
  });

  it("D3-SCR-060 a block's box is its edges inset 1 px; ECG2 slots use the row that shows ECG2", () => {
    const view = {
      mode: "monitor" as const,
      settings: createRig().snapshot().context.traineeSettings,
      profile: profileWith({ leadSet: "fiveLead" }),
      dialog: undefined,
      nibpMeasuring: false,
      alarmsRunning: true,
      alarmsOff: false,
      therapy: NO_THERAPY_FACTS,
      pacer: undefined,
    };
    const layout = mainLayoutOf(view);
    expect(focusBoxOf("ecgBlock", layout, undefined)).toEqual({
      left: 536,
      top: 48,
      right: 798,
      bottom: 138,
    });
    expect(focusBoxOf("ecg2Lead", layout, "wave2")).toEqual({
      left: 2,
      top: 178,
      right: 73,
      bottom: 203,
    });
    expect(focusBoxOf("ecg2Gain", layout, undefined)).toBeUndefined();
    expect(focusBoxOf("pacerRate", layout, undefined)).toBeDefined();
  });
});

describe("MonitorD3 cursor: edit and look of the category", () => {
  it("D3-SCR-063 D3-PWR-081 MN02 MN03 MN04 a press on the category puts it in edit, a detent shows the other value, a press applies it", () => {
    const rig = running("monitor");
    press(rig);
    expect(rig.snapshot().context.edit).toEqual({ targetId: "category", index: 0 });
    turn(rig, 1);
    expect(rig.snapshot().context.edit).toEqual({ targetId: "category", index: 1 });
    expect(categoryOf(rig.snapshot())).toBe("adult");
    press(rig);
    expect(rig.snapshot().context.edit).toBeUndefined();
    expect(categoryOf(rig.snapshot())).toBe("pediatric");
    expect(cursorOf(rig)).toBe("category");
  });

  it.each([
    ["menu", "press.menu"],
    ["event", "press.event"],
    ["soft1", "press.soft1"],
    ["gain", "press.gain"],
    ["lead", "press.lead"],
    ["nibp", "press.nibp"],
    ["alarmPause", "press.alarmPause"],
  ] as const)(
    "D3-SCR-064 MN05 the key %s ends an edit without applying the shown value, and then acts as without the edit",
    (_name, type) => {
      const rig = running("monitor");
      press(rig);
      turn(rig, 1);
      rig.send({ type });
      expect(rig.snapshot().context.edit).toBeUndefined();
      expect(categoryOf(rig.snapshot())).toBe("adult");
    },
  );

  it("D3-SCR-064 MN05 a turn of the mode knob ends the edit; a key that is inactive in the mode does not end it", () => {
    const rig = running("monitor");
    press(rig);
    tap(rig, "charge");
    tap(rig, "shock");
    expect(rig.snapshot().context.edit).toBeDefined();
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(rig.snapshot().context.edit).toBeUndefined();
    expect(categoryOf(rig.snapshot())).toBe("adult");
  });

  it("D3-SCR-064 MN08 MN09 menu and event end an edit and open their panel", () => {
    const menu = running("monitor");
    press(menu);
    tap(menu, "menu");
    expect(panelOf(menu)).toBe("main");
    expect(menu.snapshot().context.edit).toBeUndefined();
    const event = running("monitor");
    press(event);
    tap(event, "event");
    expect(panelOf(event)).toBe("markEvent");
  });

  it("D3-SCR-063 a detent in edit stops at the ends of the list: Adu and Ped, no wrap", () => {
    const rig = running("monitor");
    press(rig);
    turn(rig, -1);
    expect(rig.snapshot().context.edit).toEqual({ targetId: "category", index: 0 });
    turn(rig, 5);
    expect(rig.snapshot().context.edit).toEqual({ targetId: "category", index: 1 });
  });
});

describe("MonitorD3 cursor: the editable fields and the panels of the blocks", () => {
  it("D3-SCR-063 D3-ECG-008 the ECG1 lead slot is an editable field: a press enters edit; so are the pacer fields: a press on Pacer Rate enters edit with one tone-key", () => {
    const rig = running("monitor");
    turn(rig, 2);
    expect(cursorOf(rig)).toBe("ecg1Lead");
    press(rig);
    expect(rig.snapshot().context.edit).toBeDefined();
    const pacer = running("pacer");
    const pacerBefore = tones(pacer).length;
    press(pacer);
    expect(pacer.snapshot().context.edit).toBeDefined();
    expect(tones(pacer)).toHaveLength(pacerBefore + 1);
  });

  it("D3-SCR-065 MN07 a press on the focused date and time shows the notice and the cursor stays", () => {
    const rig = running("monitor");
    turn(rig, 1);
    expect(cursorOf(rig)).toBe("dateTime");
    press(rig);
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(cursorOf(rig)).toBe("dateTime");
    expect(panelOf(rig)).toBeUndefined();
  });

  it.each([
    ["ecgBlock", 5, "ecgSetup", "sweep"],
    ["spo2Block", 6, "spo2Setup", "sweep"],
    ["prBlock", 7, "prSetup", "paraAlarm"],
    ["co2Block", 8, "co2Setup", "sweep"],
    ["nibpBlock", 9, "nibpSetup", "initialPressure"],
  ] as const)(
    "D3-SCR-065 MN06 a press on the focused %s opens its setup panel and hides the cursor",
    (block, detents, menu, first) => {
      const rig = running("monitor");
      turn(rig, detents);
      expect(cursorOf(rig)).toBe(block);
      press(rig);
      expect(panelOf(rig)).toBe(menu);
      expect(rig.snapshot().context.panel?.focus).toBe(first);
    },
  );

  it("D3-SCR-065 AED mode has no block to press", () => {
    const rig = running("aed");
    expect(cursorOrder(rig).some((id) => id.endsWith("Block"))).toBe(false);
  });
});

describe("MonitorD3 cursor: after a panel", () => {
  it("D3-SCR-066 MN20 the cursor is kept while a panel is open and returns to its element when the panel closes; no timeout", () => {
    const rig = running("monitor");
    turn(rig, 3);
    tap(rig, "menu");
    expect(panelOf(rig)).toBe("main");
    expect(cursorOf(rig)).toBe("ecg1Gain");
    rig.advance(600_000);
    expect(cursorOf(rig)).toBe("ecg1Gain");
    tap(rig, "menu");
    expect(panelOf(rig)).toBeUndefined();
    expect(cursorOf(rig)).toBe("ecg1Gain");
  });

  it("D3-SCR-066 the lead and gain keys do not move the cursor", () => {
    const rig = running("monitor");
    turn(rig, 3);
    tap(rig, "lead");
    tap(rig, "gain");
    expect(cursorOf(rig)).toBe("ecg1Gain");
  });

  it("D3-SCR-066 when the element is no longer shown the cursor returns to the home of the mode", () => {
    let shown = true;
    const rig = running(
      "monitor",
      {},
      {
        targets: (view) => [
          ...DEVICE_TARGETS(view).slice(0, 1),
          ...(shown ? [{ id: "ecg1Lead", enabled: true }] : []),
        ],
      },
    );
    turn(rig, 1);
    expect(cursorOf(rig)).toBe("ecg1Lead");
    tap(rig, "menu");
    shown = false;
    tap(rig, "menu");
    expect(panelOf(rig)).toBeUndefined();
    expect(cursorOf(rig)).toBe("category");
  });
});
