import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { controlAt } from "../machine/panel.test-support.js";
import { monitoredPatient } from "../monitoring/patient.test-support.js";
import {
  INSTANT_PROFILE,
  cleanupDevices,
  renderOnDevice,
  stubBrowser,
  touchAt,
} from "../view.test-support.js";

import type { RenderedDevice } from "../view.test-support.js";

beforeEach(stubBrowser);
afterEach(cleanupDevices);

/** The temperature window shows an alarm: T1 high at 41 degrees, 1 s after the switch-on. */
const HOT = monitoredPatient({ vitals: { temperatureC: 41 } });

/** The factory profile with the instant start; the HR alarms are off, so no beat is needed. */
function profile(alarms: Partial<MonitorB8SetupProfile["alarms"]> = {}): MonitorB8SetupProfile {
  return {
    ...INSTANT_PROFILE,
    alarms: {
      ...monitorB8FactoryProfile.alarms,
      hr: { enabled: false, high: 150, low: 50 },
      ...alarms,
    },
  };
}

function query(device: RenderedDevice, selector: string): Element | null {
  return device.view.container.querySelector(selector);
}

/** The device with an alarm, the `Audible & Visual` tab open by a touch on the icon slot. */
function audibleDevice(alarms: Partial<MonitorB8SetupProfile["alarms"]> = {}): RenderedDevice {
  const device = renderOnDevice({ setup: profile(alarms), patient: HOT });
  device.host.clock.advanceBy(1000);
  touchAt(device, 80, 55);
  return device;
}

/** A touch on a control of the page of the open panel: 158 x 58 px at a column and a row (B8-SCR-071). */
function touchControl(device: RenderedDevice, x: number, row: number): void {
  const point = controlAt(x, row);
  touchAt(device, point.x, point.y);
}

function dots(device: RenderedDevice): readonly (string | null)[] {
  return [
    ...device.view.container.querySelectorAll("[data-testid='panel-control'][data-kind='radio']"),
  ]
    .filter((radio) => radio.querySelector("[data-testid='mark-dot']") !== null)
    .map((radio) => radio.getAttribute("data-id"));
}

const ACTIVATE_ALL = { x: 72, row: 0 } as const;
const PAUSE_ALL = { x: 72, row: 1 } as const;
const RADIO_X = 72;
/** The first row of the radio buttons: rows 3 to 7 (B8-ALM-169). */
const RADIO_ROW = 3;

describe("MonitorB8 Audible & Visual on the device: a touch on its controls (B8-ALM-132, B8-ALM-133, B8-ALM-150)", () => {
  it("B8-ALM-132 B8-ALM-169 a touch on Pause All Audio for 5 min starts a 5 min pause from the panel: the pause indicator shows 5:00 and counts down, the alarm message leaves, the panel stays open", () => {
    const device = audibleDevice();
    expect(query(device, "[data-testid='message-box']")).not.toBeNull();
    touchControl(device, PAUSE_ALL.x, PAUSE_ALL.row);
    expect(query(device, "[data-testid='audio-icon']")?.getAttribute("data-icon")).toBe("paused");
    expect(query(device, "[data-testid='audio-countdown']")?.textContent).toBe("5:00");
    device.host.clock.advanceBy(1000);
    expect(query(device, "[data-testid='audio-countdown']")?.textContent).toBe("4:59");
    expect(query(device, "[data-testid='message-box']")).toBeNull();
    expect(query(device, "[data-testid='menu-panel']")?.getAttribute("data-menu")).toBe(
      "alarmsSetup",
    );
  });

  it("B8-ALM-150 B8-ALM-169 a touch on a radio button selects its group: the dot moves to it, exactly one radio has a dot, and the alarm area shows the audio-off indicator with its text", () => {
    const device = audibleDevice();
    expect(dots(device)).toEqual(["audioOff.none"]);
    touchControl(device, RADIO_X, RADIO_ROW + 2);
    expect(dots(device)).toEqual(["audioOff.ecg"]);
    expect(query(device, "[data-testid='audio-off-group']")?.textContent).toBe("ECG");
    touchControl(device, RADIO_X, RADIO_ROW + 3);
    expect(dots(device)).toEqual(["audioOff.apneaEcg"]);
    expect(query(device, "[data-testid='audio-off-group']")?.textContent).toBe("APN ECG");
    touchControl(device, RADIO_X, RADIO_ROW + 4);
    expect(dots(device)).toEqual(["audioOff.all"]);
    expect(query(device, "[data-testid='audio-off-group']")?.textContent).toBe("ALL");
    touchControl(device, RADIO_X, RADIO_ROW + 1);
    expect(dots(device)).toEqual(["audioOff.apnea"]);
    expect(query(device, "[data-testid='audio-off-group']")?.textContent).toBe("APN");
    touchControl(device, RADIO_X, RADIO_ROW);
    expect(dots(device)).toEqual(["audioOff.none"]);
    expect(query(device, "[data-testid='audio-off-group']")).toBeNull();
  });

  it("B8-ALM-133 B8-ALM-169 a touch on Activate All Audible Alarms ends a running pause, sets the group to None and restores the alarm", () => {
    const device = audibleDevice({ audioOffGroup: "all" });
    touchControl(device, PAUSE_ALL.x, PAUSE_ALL.row);
    expect(query(device, "[data-testid='audio-countdown']")?.textContent).toBe("5:00");
    expect(dots(device)).toEqual(["audioOff.all"]);
    touchControl(device, ACTIVATE_ALL.x, ACTIVATE_ALL.row);
    expect(query(device, "[data-testid='audio-countdown']")).toBeNull();
    expect(query(device, "[data-testid='audio-off-group']")).toBeNull();
    expect(dots(device)).toEqual(["audioOff.none"]);
    expect(query(device, "[data-testid='message-box']")).not.toBeNull();
  });

  it("B8-ALM-154 a radio button neither starts nor ends a pause: the countdown keeps running when a group is selected", () => {
    const device = audibleDevice();
    touchControl(device, PAUSE_ALL.x, PAUSE_ALL.row);
    device.host.clock.advanceBy(3000);
    touchControl(device, RADIO_X, RADIO_ROW + 2);
    expect(query(device, "[data-testid='audio-countdown']")?.textContent).toBe("4:57");
    expect(dots(device)).toEqual(["audioOff.ecg"]);
  });

  it("B8-ALM-170 B8-ALM-171 B8-ALM-172 the volume and the light spinners step by a touch on their halves and apply at once: the value shows, the boundaries stay", () => {
    const device = audibleDevice();
    const value = (id: string): string | undefined =>
      device.view.container.querySelector(
        `[data-testid='panel-control'][data-id='${id}'] [data-testid='spinner-value']`,
      )?.textContent;
    expect([value("volumeHighMedium"), value("volumeLow"), value("lightPercent")]).toEqual([
      "7",
      "7",
      "100",
    ]);
    const up = (y: number): void => {
      touchAt(device, 443 + 158 - 30, y);
    };
    const down = (y: number): void => {
      touchAt(device, 443 + 20, y);
    };
    for (let count = 0; count < 4; count += 1) {
      up(277 + 29);
    }
    expect(value("volumeHighMedium")).toBe("10");
    up(277 + 29);
    expect(value("volumeHighMedium")).toBe("10");
    down(277 + 29);
    expect(value("volumeHighMedium")).toBe("9");
    up(373 + 29);
    expect(value("volumeLow")).toBe("8");
    down(455 + 29);
    expect(value("lightPercent")).toBe("90");
    up(455 + 29);
    up(455 + 29);
    expect(value("lightPercent")).toBe("100");
  });

  it("B8-ALM-169 the panel is drawn on the device: the title, the five tabs, the label of the radio group and the Close key", () => {
    const device = audibleDevice();
    expect(query(device, "[data-testid='panel-title']")?.textContent).toBe("Alarms Setup");
    expect(device.view.container.querySelectorAll("[data-testid='panel-tab']")).toHaveLength(5);
    expect(query(device, "[data-testid='panel-exit']")?.getAttribute("data-exit")).toBe("close");
    expect(
      query(device, "[data-testid='panel-tab'][data-selected='true']")?.getAttribute("data-id"),
    ).toBe("audibleVisual");
  });
});

describe("MonitorB8 CO2 window and the Apnea (CO2) list on the device (B8-ALM-096, B8-ALM-184, OQ-1477)", () => {
  /** The centre of the CO2 window, of the second tab of the second row of tabs, of the list of Apnea (CO2) in the third column and of its rows `Alarm On` and `Alarm Off`. */
  const CO2_WINDOW = { x: 1119, y: 639 } as const;
  const ALARMS_TAB = { x: 6 + 158 + 79, y: 232 } as const;
  const APNEA_LIST = { x: 442 + 79, y: 668 + 29 } as const;
  const ALARM_ON_ROW = { x: 442 + 79, y: 668 + 58 + 29 } as const;
  const ALARM_OFF_ROW = { x: 442 + 79, y: 668 + 58 + 58 + 29 } as const;

  function bells(device: RenderedDevice): number {
    return device.view.container.querySelectorAll(
      "[data-testid='window-co2'] [data-testid='alarm-off-bell']",
    ).length;
  }

  it("B8-ALM-096 B8-ALM-184 OQ-1477 a touch on Alarm Off in the Apnea (CO2) list of the CO2 tab Alarms puts the alarm-off symbol into the CO2 window while the EtCO2 alarm is on, and Alarm On takes it away", () => {
    const device = renderOnDevice({ setup: profile(), patient: HOT });
    device.host.clock.advanceBy(1000);
    expect(bells(device)).toBe(0);
    touchAt(device, CO2_WINDOW.x, CO2_WINDOW.y);
    touchAt(device, ALARMS_TAB.x, ALARMS_TAB.y);
    touchAt(device, APNEA_LIST.x, APNEA_LIST.y);
    touchAt(device, ALARM_OFF_ROW.x, ALARM_OFF_ROW.y);
    expect(device.runtime.snapshot().context.apneaAlarmOn).toBe(false);
    expect(device.runtime.snapshot().context.settings.alarms.etco2.enabled).toBe(true);
    expect(bells(device)).toBe(1);
    touchAt(device, APNEA_LIST.x, APNEA_LIST.y);
    touchAt(device, ALARM_ON_ROW.x, ALARM_ON_ROW.y);
    expect(device.runtime.snapshot().context.apneaAlarmOn).toBe(true);
    expect(bells(device)).toBe(0);
  });
});
