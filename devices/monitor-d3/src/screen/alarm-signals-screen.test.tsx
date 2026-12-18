import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { withLimit, withRowEnabled } from "../alarm/alarm-settings-update.js";
import { quietRig } from "../machine/alarm.test-support.js";
import { createRunningRig, withBattery, withMains } from "../machine/machine-rig.test-support.js";
import { sensorPatient } from "../machine/monitoring.test-support.js";
import { openMainMenu, panelOf, tap } from "../machine/ui.test-support.js";
import { ASYSTOLE } from "../monitoring/patient.test-support.js";
import { blockViewOf } from "./block-model.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { PHYS_BOX, PHYS_STATUS_TEXT_X, PHYS_TEXT_X, TECH_BOX, TECH_TEXT_X } from "./layout.js";
import { layoutOf } from "./mode-layout.js";
import { ParameterBlock } from "./ParameterBlocks.js";
import {
  FULL,
  HIGH,
  allByTestId,
  boxOfRect,
  byTestId,
  numberAttribute,
  translator,
} from "./screen.test-support.js";
import { renderRig } from "./ui-render.test-support.js";

import type { AlarmSettings } from "../alarm/alarm-settings.js";
import type { MachineRig } from "../machine/machine-rig.test-support.js";

beforeEach(installCanvasStub);
afterEach(() => {
  cleanup();
  restoreCanvas();
});

function configure(rig: MachineRig, change: (settings: AlarmSettings) => AlarmSettings): void {
  const settings = rig.snapshot().context.traineeSettings;
  rig.send({
    type: "trainee.settingsChanged",
    settings: { ...settings, alarms: change(settings.alarms) },
  });
}

const text = (root: HTMLElement, id: string): string | undefined =>
  allByTestId(root, id)[0]?.textContent ?? undefined;

describe("MonitorD3 alarm signals on the screen: a limit alarm", () => {
  it("D3-ALM-090 D3-ALM-092 D3-ALM-093 D3-MSG-002 D3-MSG-003 D3-MSG-010 D3-SCR-025 D3-SCR-027 HR 120 against the high limit 119 gives the yellow box x 272..518, y 3..41 with ** HR Too High at x 280 in alarmText; the technical area stays empty", () => {
    const rig = quietRig();
    const screen = renderRig(rig);
    configure(rig, (settings) => withLimit(settings, "hr", "adult", "high", 119));
    screen.refresh();
    const box = byTestId(screen.root, "phys-alarm-box");
    expect(boxOfRect(box)).toEqual(PHYS_BOX);
    expect(box.getAttribute("fill")).toBe(FULL.alarmMediumFill);
    const label = byTestId(screen.root, "phys-alarm-text");
    expect(label.textContent).toBe("** HR Too High");
    expect(numberAttribute(label, "x")).toBe(PHYS_TEXT_X);
    expect(label.getAttribute("fill")).toBe(FULL.alarmText);
    expect(allByTestId(screen.root, "tech-alarm-box")).toHaveLength(0);
  });

  it("D3-ALM-105 D3-ALM-106 D3-SCR-044 the HR value and the high limit are drawn 500 ms and not drawn 500 ms from the frame the alarm became active (0, 499, 500, 999, 1000 ms); the low limit and the rest of the block stay", () => {
    const rig = quietRig();
    const screen = renderRig(rig);
    configure(rig, (settings) => withLimit(settings, "hr", "adult", "high", 119));
    const from = rig.clock.now();
    const phases: string[] = [];
    for (const offset of [0, 499, 500, 999, 1000]) {
      screen.advance(from + offset - rig.clock.now());
      const ecg = byTestId(screen.root, "block-ecgBlock");
      phases.push(
        [
          allByTestId(ecg, "block-value").length,
          allByTestId(ecg, "limit-high").length,
          allByTestId(ecg, "limit-low").length,
          allByTestId(ecg, "block-label").length,
        ].join(""),
      );
    }
    expect(phases).toEqual(["1111", "1111", "0011", "0011", "1111"]);
    expect(
      byTestId(screen.root, "block-ecgBlock").querySelector("[data-testid='limit-high']")
        ?.textContent,
    ).toBe("119");
  });

  it("D3-ALM-105 D3-ALM-161 D3-ALM-163 an alarm acknowledged by Alarm Reset shows √ before its message and the reset symbol, and its numeric keeps flashing", () => {
    const rig = quietRig();
    const screen = renderRig(rig);
    configure(rig, (settings) => withLimit(settings, "hr", "adult", "high", 119));
    screen.send({ type: "alarm.resetPressed" });
    expect(text(screen.root, "phys-alarm-text")).toBe("√ ** HR Too High");
    expect(byTestId(screen.root, "alarm-status-symbol").getAttribute("data-symbol")).toBe(
      "alarmReset",
    );
    screen.advance(500);
    expect(allByTestId(byTestId(screen.root, "block-ecgBlock"), "block-value")).toHaveLength(0);
  });

  it("D3-ALM-096 D3-ALM-170 a latched alarm shows its message with the time of its last trigger, and its numeric stops flashing", () => {
    const base = withMains(true);
    const rig = quietRig("monitor", {
      setup: { ...base, alarms: { ...base.alarms, latching: true } },
    });
    const screen = renderRig(rig);
    configure(rig, (settings) => withLimit(settings, "hr", "adult", "high", 119));
    const triggered = rig.clock.now();
    configure(rig, (settings) => withLimit(settings, "hr", "adult", "high", 120));
    screen.refresh();
    const stamp = new Date(triggered).toISOString().slice(11, 19);
    expect(text(screen.root, "phys-alarm-text")).toBe(`** HR Too High ${stamp}`);
    for (const offset of [0, 600]) {
      screen.advance(offset);
      expect(allByTestId(byTestId(screen.root, "block-ecgBlock"), "block-value")).toHaveLength(1);
    }
  });
});

describe("MonitorD3 alarm signals on the screen: the states", () => {
  it("D3-ALM-097 D3-ALM-100 D3-ALM-101 D3-ALM-132 D3-ALM-134 D3-SCR-024 AP17 a pause shows Alarm Pause 2 min at x 272 without a box and the pause symbol, Alarm Pause 1 min from 60 s before the end and the normal look again at 120 s", () => {
    const rig = quietRig();
    const screen = renderRig(rig);
    screen.send({ type: "press.alarmPause" });
    screen.send({ type: "release.alarmPause" });
    const area = (): Element => byTestId(screen.root, "phys-alarm-area");
    expect(area().getAttribute("data-look")).toBe("plain");
    expect(text(screen.root, "phys-alarm-text")).toBe("Alarm Pause 2 min");
    expect(numberAttribute(byTestId(screen.root, "phys-alarm-text"), "x")).toBe(PHYS_STATUS_TEXT_X);
    expect(allByTestId(screen.root, "phys-alarm-box")).toHaveLength(0);
    expect(byTestId(screen.root, "alarm-status-symbol").getAttribute("data-symbol")).toBe(
      "alarmPause",
    );
    screen.advance(59_999);
    expect(text(screen.root, "phys-alarm-text")).toBe("Alarm Pause 2 min");
    screen.advance(1);
    expect(text(screen.root, "phys-alarm-text")).toBe("Alarm Pause 1 min");
    screen.advance(59_999);
    expect(text(screen.root, "phys-alarm-text")).toBe("Alarm Pause 1 min");
    screen.advance(1);
    expect(allByTestId(screen.root, "phys-alarm-text")).toHaveLength(0);
    expect(allByTestId(screen.root, "alarm-status-symbol")).toHaveLength(0);
  });

  it("D3-ALM-098 D3-ALM-101 D3-ALM-136 D3-MAN-005 alarms off in Manual Defib mode: Alarm Off at x 272 in text colour without a box and the alarm off symbol", () => {
    const rig = quietRig("manual");
    const screen = renderRig(rig);
    expect(text(screen.root, "phys-alarm-text")).toBe("Alarm Off");
    expect(byTestId(screen.root, "phys-alarm-text").getAttribute("fill")).toBe(FULL.text);
    expect(byTestId(screen.root, "alarm-status-symbol").getAttribute("data-symbol")).toBe(
      "alarmOff",
    );
    expect(allByTestId(screen.root, "phys-alarm-box")).toHaveLength(0);
  });

  it("D3-ALM-099 D3-ALM-101 D3-ALM-138 D3-SCR-026 in AED mode the physiological area is empty, no symbol shows and a technical alarm is a box in the technical area", () => {
    const rig = createRunningRig("aed", { setup: withBattery(10, withMains(false)) });
    const screen = renderRig(rig);
    expect(allByTestId(screen.root, "phys-alarm-area")).toHaveLength(0);
    expect(allByTestId(screen.root, "alarm-status-symbol")).toHaveLength(0);
    const box = byTestId(screen.root, "tech-alarm-box");
    expect(boxOfRect(box)).toEqual(TECH_BOX);
    expect(numberAttribute(byTestId(screen.root, "tech-alarm-text"), "x")).toBe(TECH_TEXT_X);
  });

  it("D3-ALM-101 D3-ALM-102 audio off shows the audio off symbol with the messages as in normal", () => {
    const base = withMains(true);
    const rig = createRunningRig("monitor", {
      setup: { ...base, alarms: { ...base.alarms, audioOff: "enabled" } },
    });
    const screen = renderRig(rig);
    screen.send({ type: "alarm.volumeSet", volume: 0 });
    expect(byTestId(screen.root, "alarm-status-symbol").getAttribute("data-symbol")).toBe(
      "audioOff",
    );
    expect(text(screen.root, "tech-alarm-text")).toMatch(/Lead Off|Sensor Off/u);
  });

  it("D3-ALM-093 D3-SCR-087 high contrast: the alarm boxes and their text keep their colours and the status text follows the palette text", () => {
    const contrast = {
      ...withMains(true),
      display: { ...withMains(true).display, highContrast: true },
    };
    const rig = createRunningRig("manual", { setup: contrast });
    const screen = renderRig(rig);
    expect(screen.root.getAttribute("data-palette")).toBe("highContrast");
    expect(byTestId(screen.root, "phys-alarm-text").getAttribute("fill")).toBe(HIGH.text);
    const high = quietRig("monitor", { setup: contrast });
    const second = renderRig(high);
    second.send({ type: "patient.updated", snapshot: sensorPatient({ rhythm: ASYSTOLE }) });
    second.advance(5000);
    expect(second.root.getAttribute("data-palette")).toBe("highContrast");
    expect(byTestId(second.root, "phys-alarm-box").getAttribute("fill")).toBe(HIGH.alarmHighFill);
    expect(byTestId(second.root, "phys-alarm-text").getAttribute("fill")).toBe(HIGH.alarmText);
  });

  it("D3-SCR-076 D3-ALM-142 with a menu open the top row stays live and the Alarm Pause key works and the panel stays open", () => {
    const rig = quietRig();
    const screen = renderRig(rig);
    openMainMenu(rig);
    screen.refresh();
    expect(panelOf(rig)).toBe("main");
    tap(rig, "alarmPause");
    screen.refresh();
    expect(panelOf(rig)).toBe("main");
    expect(text(screen.root, "phys-alarm-text")).toBe("Alarm Pause 2 min");
    expect(byTestId(screen.root, "alarm-status-symbol").getAttribute("data-symbol")).toBe(
      "alarmPause",
    );
  });
});

describe("MonitorD3 alarm signals on the blocks: the alarm-off cross", () => {
  function renderBlockOf(
    rig: MachineRig,
    id: "ecgBlock" | "nibpBlock",
    value: number,
  ): HTMLElement {
    const snapshot = rig.snapshot();
    const slot = layoutOf({
      mode: "monitor",
      monitorPara: snapshot.context.profile.manual.monitorPara,
      wave2: "ecg2",
      panelOpen: false,
    }).blocks.find((block) => block.id === id);
    if (slot === undefined) {
      throw new Error(`The layout has no block ${id}`);
    }
    const view = blockViewOf(
      slot,
      snapshot.context.profile,
      "adult",
      translator(),
      { hr: value, heart: false, pvcs: undefined },
      undefined,
      undefined,
      snapshot.context.traineeSettings.alarms,
    );
    return render(() => (
      <svg>
        <ParameterBlock view={view} colours={FULL} />
      </svg>
    )).container;
  }

  it("D3-ALM-194 D3-SCR-043 a row switched Off draws the cross instead of its limits; NIBP only when all three rows are off", () => {
    const rig = quietRig();
    configure(rig, (settings) => withRowEnabled(settings, "hr", false));
    const ecg = renderBlockOf(rig, "ecgBlock", 80);
    expect(allByTestId(ecg, "alarm-off-mark")).toHaveLength(1);
    expect(allByTestId(ecg, "limit-high")).toHaveLength(0);
    cleanup();
    configure(rig, (settings) =>
      withRowEnabled(withRowEnabled(settings, "nibpSys", false), "nibpMean", false),
    );
    expect(allByTestId(renderBlockOf(rig, "nibpBlock", 0), "alarm-off-mark")).toHaveLength(0);
    cleanup();
    configure(rig, (settings) => withRowEnabled(settings, "nibpDia", false));
    const nibp = renderBlockOf(rig, "nibpBlock", 0);
    expect(allByTestId(nibp, "alarm-off-mark")).toHaveLength(1);
    expect(allByTestId(nibp, "limit-high")).toHaveLength(0);
  });

  it("D3-ALM-105 D3-SCR-041 a displayed value of 0 draws like any other value", () => {
    const rig = quietRig();
    const root = renderBlockOf(rig, "ecgBlock", 0);
    expect(text(root, "block-value")).toBe("0");
    expect(allByTestId(root, "no-value-bar")).toHaveLength(0);
  });
});
