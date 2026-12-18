import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { NIBP_START_KEY, examplePatient } from "../machine/nibp-rig.test-support.js";
import { ASYSTOLE, SINUS_60, monitoredPatient } from "../monitoring/patient.test-support.js";
import {
  INSTANT_PROFILE,
  cleanupDevices,
  renderOnDevice,
  stubBrowser,
  touchAt,
} from "../view.test-support.js";
import { SCREEN_THEME } from "./theme.js";

import type { RenderedDevice } from "../view.test-support.js";

beforeEach(stubBrowser);
afterEach(cleanupDevices);

/** The temperature window shows an alarm: T1 high at 41 °C, 1 s after the switch-on. */
const HOT = monitoredPatient({ vitals: { temperatureC: 41 } });

/** The factory profile with the instant start and changes of the alarms; the HR alarms are off, so no beat is needed. */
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

function alarmDevice(alarms: Partial<MonitorB8SetupProfile["alarms"]> = {}): RenderedDevice {
  const device = renderOnDevice({ setup: profile(alarms), patient: HOT });
  device.host.clock.advanceBy(1000);
  return device;
}

/** The centre of the alarm icon slot, the first message box and the audio pause key in screen px. */
const ICON_SLOT_POINT = { x: 80, y: 50 } as const;
const FIRST_BOX_POINT = { x: 241, y: 56 } as const;
const PAUSE_KEY_POINT = { x: 1227, y: 988 } as const;

function query(device: RenderedDevice, selector: string): Element | null {
  return device.view.container.querySelector(selector);
}

function lamp(device: RenderedDevice, id: string): HTMLElement {
  const found = device.view.container.querySelector<HTMLElement>(`[data-led-id="${id}"]`);
  expect(found, id).not.toBeNull();
  return found ?? device.view.container;
}

/** The peak opacity of the glow inside a lit lamp (B8-CTL-056). */
function peakOpacity(root: HTMLElement): number {
  return Math.max(
    ...[...root.querySelectorAll("stop")].map((stop) => Number(stop.getAttribute("stop-opacity"))),
  );
}

function pauseKeyFill(device: RenderedDevice): string | null {
  return (
    query(device, "[data-testid='menu-key'][data-key='audioPause'] rect")?.getAttribute("fill") ??
    null
  );
}

describe("MonitorB8 screen: the alarm area and the icon slot", () => {
  it("B8-MSG-002 B8-ALM-080 B8-ALM-083 B8-ALM-084 B8-SCR-015 an active alarm shows one medium message box at x 165, 152 x 97 px, in alarmMediumFill with alarmMediumText, text centred on two lines T1 / high", () => {
    const device = alarmDevice();
    const boxes = device.view.container.querySelectorAll("[data-testid='message-box']");
    expect(boxes).toHaveLength(1);
    const [box] = boxes;
    expect(box?.getAttribute("data-message")).toBe("t1High");
    expect(box?.getAttribute("data-kind")).toBe("medium");
    const rect = box?.querySelector("rect");
    expect(rect?.getAttribute("x")).toBe("165");
    expect(rect?.getAttribute("width")).toBe("152");
    expect(rect?.getAttribute("fill")).toBe(SCREEN_THEME.alarmMediumFill);
    expect(
      [...(box?.querySelectorAll("text") ?? [])].map((text) => [
        text.textContent,
        text.getAttribute("fill"),
      ]),
    ).toEqual([
      ["T1", SCREEN_THEME.alarmMediumText],
      ["high", SCREEN_THEME.alarmMediumText],
    ]);
  });

  it("B8-ALM-087 B8-SCR-020 a touch on the icon slot opens Alarms Setup at the tab Audible & Visual", () => {
    const device = alarmDevice();
    expect(device.runtime.snapshot().context.panel).toBeUndefined();
    touchAt(device, ICON_SLOT_POINT.x, ICON_SLOT_POINT.y);
    const { panel } = device.runtime.snapshot().context;
    expect(panel).toMatchObject({ menu: "alarmsSetup", tab: "audibleVisual" });
    expect(query(device, "[data-testid='menu-panel']")).not.toBeNull();
  });

  it("B8-ALM-088 B8-SCR-020 a touch on a message box has no effect: no panel opens, nothing gets the focus and the alarm stays", () => {
    const device = alarmDevice();
    touchAt(device, FIRST_BOX_POINT.x, FIRST_BOX_POINT.y);
    const { context } = device.runtime.snapshot();
    expect(context.panel).toBeUndefined();
    expect(context.focus).toBeUndefined();
    expect(device.view.container.querySelectorAll("[data-testid='message-box']")).toHaveLength(1);
  });

  it("B8-SCR-019 B8-ALM-089 B8-ALM-120 B8-ALM-131 the pause key press shows the pause indicator with 2:00, then 1:59 and 1:58 one and two seconds later, and the message leaves", () => {
    const device = alarmDevice();
    touchAt(device, PAUSE_KEY_POINT.x, PAUSE_KEY_POINT.y);
    expect(query(device, "[data-testid='audio-icon']")?.getAttribute("data-icon")).toBe("paused");
    expect(query(device, "[data-testid='audio-countdown']")?.textContent).toBe("2:00");
    device.host.clock.advanceBy(999);
    expect(query(device, "[data-testid='audio-countdown']")?.textContent).toBe("2:00");
    device.host.clock.advanceBy(1);
    expect(query(device, "[data-testid='audio-countdown']")?.textContent).toBe("1:59");
    device.host.clock.advanceBy(1000);
    expect(query(device, "[data-testid='audio-countdown']")?.textContent).toBe("1:58");
    expect(device.view.container.querySelectorAll("[data-testid='message-box']")).toHaveLength(0);
  });

  it("B8-ALM-089 B8-ALM-153 B8-SCR-019 OQ-1476 a selected audio-off group shows the audio-off indicator with the text ALL, ECG, APN or APN ECG below it, and no countdown", () => {
    for (const [group, text] of [
      ["all", "ALL"],
      ["ecg", "ECG"],
      ["apnea", "APN"],
      ["apneaEcg", "APN ECG"],
    ] as const) {
      const device = alarmDevice({ audioOffGroup: group });
      expect(query(device, "[data-testid='audio-icon']")?.getAttribute("data-icon")).toBe("off");
      expect(query(device, "[data-testid='audio-off-group']")?.textContent).toBe(text);
      expect(query(device, "[data-testid='audio-countdown']")).toBeNull();
      cleanupDevices();
      stubBrowser();
    }
  });

  it("B8-ALM-089 OQ-1253 the pause indicator wins over the audio-off indicator", () => {
    const device = alarmDevice({ audioOffGroup: "ecg" });
    touchAt(device, PAUSE_KEY_POINT.x, PAUSE_KEY_POINT.y);
    expect(query(device, "[data-testid='audio-icon']")?.getAttribute("data-icon")).toBe("paused");
    expect(query(device, "[data-testid='audio-off-group']")).toBeNull();
    expect(query(device, "[data-testid='audio-countdown']")?.textContent).toBe("2:00");
  });
});

describe("MonitorB8 screen: the parameter windows in alarm", () => {
  it("B8-SCR-045 a window, a menu key and a lamp whose picture does not change keep their elements while the T1 window in alarm is drawn again", () => {
    const device = alarmDevice();
    const since = device.runtime.snapshot().context.alarms.set.instances[0]?.activeSinceMs ?? 0;
    const spo2 = query(device, "[data-testid='window-spo2']");
    const homeKey = query(device, "[data-testid='menu-key'][data-key='home']");
    const powerLamp = query(device, "[data-led-id='power_led'] path");
    expect(powerLamp).not.toBeNull();
    expect(homeKey).not.toBeNull();
    const temperature = query(device, "[data-testid='window-temp']");
    expect(spo2).not.toBeNull();
    // 800 ms after the start of the alarm its numeric leaves the box: only that window changes.
    device.host.clock.advanceBy(since + 800 - device.host.clock.now());
    expect(query(device, "[data-testid='window-spo2']")).toBe(spo2);
    expect(query(device, "[data-testid='menu-key'][data-key='home']")).toBe(homeKey);
    expect(query(device, "[data-led-id='power_led'] path")).toBe(powerLamp);
    expect(query(device, "[data-testid='window-temp']")).not.toBe(temperature);
  });

  it("B8-SCR-045 B8-ALM-090 B8-ALM-091 the T1 numeric stands in a box of alarmMediumFill with black digits for 800 ms and has the normal look for the next 800 ms", () => {
    const device = alarmDevice();
    const since = device.runtime.snapshot().context.alarms.set.instances[0]?.activeSinceMs ?? 0;
    const phase = (afterMs: number): boolean => {
      const target = since + afterMs;
      device.host.clock.advanceBy(Math.max(0, target - device.host.clock.now()));
      return (
        query(device, "[data-testid='window-temp'] [data-testid='window-value-alarm-fill']") !==
        null
      );
    };
    expect(phase(0)).toBe(true);
    expect(phase(799)).toBe(true);
    expect(phase(800)).toBe(false);
    expect(phase(1599)).toBe(false);
    expect(phase(1600)).toBe(true);
    const fill = query(
      device,
      "[data-testid='window-temp'] [data-testid='window-value-alarm-fill']",
    );
    expect(fill?.getAttribute("fill")).toBe(SCREEN_THEME.alarmMediumFill);
    expect(
      query(device, "[data-testid='window-temp'] [data-testid='window-value']")?.getAttribute(
        "fill",
      ),
    ).toBe(SCREEN_THEME.alarmWindowText);
  });

  it("B8-ALM-090 B8-ALM-121 the window keeps its box flashing when the pause key has acknowledged the alarm, and the message is gone", () => {
    const device = alarmDevice();
    touchAt(device, PAUSE_KEY_POINT.x, PAUSE_KEY_POINT.y);
    const since = device.runtime.snapshot().context.alarms.set.instances[0]?.activeSinceMs ?? 0;
    device.host.clock.advanceBy(since + 1600 - device.host.clock.now());
    expect(
      query(device, "[data-testid='window-temp'] [data-testid='window-value-alarm-fill']"),
    ).not.toBeNull();
    expect(device.view.container.querySelectorAll("[data-testid='message-box']")).toHaveLength(0);
  });

  it("B8-ALM-096 B8-ALM-090 the limits of the window stay while its numeric is in the box", () => {
    const device = alarmDevice();
    expect(
      query(device, "[data-testid='window-temp'] [data-testid='limit-low']")?.textContent,
    ).toBe("36.0");
    expect(
      query(device, "[data-testid='window-temp'] [data-testid='limit-high']")?.textContent,
    ).toBe("39.0");
  });
});

describe("MonitorB8 screen: the alarm light and the audio pause key", () => {
  it("B8-CTL-052 B8-ALM-100 B8-ALM-101 the right part of the light flashes yellow in the phase of the box: lit for 800 ms, dark for 800 ms", () => {
    const device = alarmDevice();
    const since = device.runtime.snapshot().context.alarms.set.instances[0]?.activeSinceMs ?? 0;
    const lit = (afterMs: number): string | null => {
      device.host.clock.advanceBy(Math.max(0, since + afterMs - device.host.clock.now()));
      return lamp(device, "alarm_light_right").getAttribute("data-lit");
    };
    expect(lit(0)).toBe("true");
    expect(lit(799)).toBe("true");
    expect(lit(800)).toBe("false");
    expect(lit(1599)).toBe("false");
    expect(lit(1600)).toBe("true");
    expect(
      lamp(device, "alarm_light_right").querySelector("stop")?.getAttribute("stop-color"),
    ).toBe(SCREEN_THEME.alarmMediumFill);
  });

  it("B8-CTL-053 B8-ALM-102 B8-ALM-105 the pause key turns the left part blue and the right part dark, since the acknowledged alarm does not drive it", () => {
    const device = alarmDevice();
    expect(lamp(device, "alarm_light_left").getAttribute("data-lit")).toBe("false");
    touchAt(device, PAUSE_KEY_POINT.x, PAUSE_KEY_POINT.y);
    expect(lamp(device, "alarm_light_left").getAttribute("data-lit")).toBe("true");
    const since = device.runtime.snapshot().context.alarms.set.instances[0]?.activeSinceMs ?? 0;
    device.host.clock.advanceBy(since + 1600 - device.host.clock.now());
    expect(lamp(device, "alarm_light_right").getAttribute("data-lit")).toBe("false");
  });

  it("B8-SET-226 B8-ALM-103 both parts shine with Alarm Light %: the factory 100 gives the lit opacity 0.7 and 50 gives 0.35", () => {
    const factory = alarmDevice();
    touchAt(factory, PAUSE_KEY_POINT.x, PAUSE_KEY_POINT.y);
    expect(peakOpacity(lamp(factory, "alarm_light_left"))).toBeCloseTo(0.7, 5);
    cleanupDevices();
    stubBrowser();
    const dim = alarmDevice({ lightPercent: 50 });
    touchAt(dim, PAUSE_KEY_POINT.x, PAUSE_KEY_POINT.y);
    expect(peakOpacity(lamp(dim, "alarm_light_left"))).toBeCloseTo(0.35, 5);
  });

  it("B8-SCR-066 B8-ALM-106 the audio pause key is audioKeyIdle without an alarm and audioKeyAlarm while one is active, acknowledged or deactivated", () => {
    const quiet = renderOnDevice({ setup: profile(), patient: monitoredPatient() });
    quiet.host.clock.advanceBy(1000);
    expect(pauseKeyFill(quiet)).toBe(SCREEN_THEME.audioKeyIdle);
    cleanupDevices();
    stubBrowser();
    const device = alarmDevice();
    expect(pauseKeyFill(device)).toBe(SCREEN_THEME.audioKeyAlarm);
    touchAt(device, PAUSE_KEY_POINT.x, PAUSE_KEY_POINT.y);
    expect(pauseKeyFill(device)).toBe(SCREEN_THEME.audioKeyAlarm);
  });

  it("B8-ALM-134 B8-ALM-087 the pause key works with a menu panel open and does not close it", () => {
    const device = alarmDevice();
    touchAt(device, ICON_SLOT_POINT.x, ICON_SLOT_POINT.y);
    expect(device.runtime.snapshot().context.panel).toBeDefined();
    touchAt(device, PAUSE_KEY_POINT.x, PAUSE_KEY_POINT.y);
    expect(device.runtime.snapshot().context.panel).toBeDefined();
    expect(query(device, "[data-testid='menu-panel']")).not.toBeNull();
    expect(query(device, "[data-testid='audio-countdown']")?.textContent).toBe("2:00");
  });
});

/** The keys of the message boxes of the alarm area, left to right. */
function boxKeys(device: RenderedDevice): readonly (string | null)[] {
  return [...device.view.container.querySelectorAll("[data-testid='message-box']")].map((box) =>
    box.getAttribute("data-message"),
  );
}

/** A device with a cuff, the HR alarms off, and a NIBP measurement started by the key. */
function nibpDevice(
  patient = examplePatient(),
  failure?: "weakPulse" | "motion" | "timeOut" | "overpressure" | "airLeak",
): RenderedDevice {
  const device = renderOnDevice({ setup: profile(), patient });
  device.host.clock.advanceBy(1000);
  if (failure !== undefined) {
    device.runtime.send({ type: "nibp.armFailure", kind: failure });
  }
  touchAt(device, NIBP_START_KEY.x, NIBP_START_KEY.y);
  return device;
}

describe("MonitorB8 screen: the alarm boxes of the NIBP and the notice", () => {
  it("B8-SCR-061 B8-ALM-120 a release on the audio pause key pauses the alarm audio: the key is the one of the menu bar and the panel stays as it is", () => {
    const device = alarmDevice();
    expect(query(device, "[data-testid='menu-key'][data-key='audioPause']")).not.toBeNull();
    expect(query(device, "[data-testid='audio-icon']")).toBeNull();
    touchAt(device, PAUSE_KEY_POINT.x, PAUSE_KEY_POINT.y);
    expect(device.runtime.snapshot().context.alarms.audio.pause).toMatchObject({
      status: "running",
      kind: "first",
    });
  });

  it("B8-NBP-030 B8-MSG-016 a pulseless snapshot ends the measurement with Check NIBP in the alarm area, in the low priority colours", () => {
    const device = nibpDevice(examplePatient({ vitals: { systolic: null } }));
    device.host.clock.advanceBy(40_000);
    expect(boxKeys(device)).toEqual(["checkNibp"]);
    const box = query(device, "[data-testid='message-box']");
    expect(box?.getAttribute("data-kind")).toBe("low");
    expect(box?.querySelector("rect")?.getAttribute("fill")).toBe(SCREEN_THEME.alarmLowFill);
  });

  it.each([
    ["weakPulse", "checkNibp"],
    ["motion", "checkNibp"],
    ["timeOut", "checkNibp"],
    ["overpressure", "nibpCuffOcclusion"],
    ["airLeak", "nibpAirLeakageAlarm"],
  ] as const)(
    "B8-MSG-016 B8-ALM-073 the instructor failure %s shows %s in the alarm area",
    (failure, key) => {
      const device = nibpDevice(examplePatient(), failure);
      device.host.clock.advanceBy(40_000);
      expect(boxKeys(device)).toEqual([key]);
    },
  );

  it("B8-NBP-063 B8-ALM-073 a start with the cuff off the patient ends after 10 s with NIBP cuff loose in the alarm area", () => {
    const device = nibpDevice(examplePatient({ attachments: { nibpCuff: false } }));
    device.host.clock.advanceBy(9000);
    expect(boxKeys(device)).toEqual([]);
    device.host.clock.advanceBy(2000);
    expect(boxKeys(device)).toEqual(["nibpCuffLooseAlarm"]);
  });

  it("B8-NBP-064 B8-ALM-073 a cuff taken off during a measurement ends it at once with NIBP cuff loose in the alarm area", () => {
    const device = nibpDevice();
    device.host.clock.advanceBy(5000);
    expect(boxKeys(device)).toEqual([]);
    device.host.setPatient(examplePatient({ attachments: { nibpCuff: false } }));
    expect(boxKeys(device)).toEqual(["nibpCuffLooseAlarm"]);
  });

  it("B8-MSG-006 B8-ALM-081 Leads off is shown in the alarm area and on the ECG row while its condition holds, and both leave in the frame the cable is back", () => {
    const device = renderOnDevice({ setup: profile(), patient: monitoredPatient() });
    device.host.clock.advanceBy(2000);
    device.host.setPatient(
      monitoredPatient({ attachments: { ecgLeads: { set: "none", off: [] } } }),
    );
    expect(boxKeys(device)).toEqual(["leadsOff"]);
    expect(
      query(device, "[data-testid='field-ecg1'] [data-testid='field-message']"),
    ).not.toBeNull();
    device.host.setPatient(monitoredPatient());
    expect(boxKeys(device)).toEqual([]);
    expect(query(device, "[data-testid='field-ecg1'] [data-testid='field-message']")).toBeNull();
  });

  it("B8-MSG-005 B8-ALM-086 B8-ALM-144 a while message leaves in the frame its condition ends and a latched alarm stays after its cause has ended", () => {
    const device = renderOnDevice({
      setup: profile(),
      patient: monitoredPatient({ rhythm: ASYSTOLE }),
    });
    device.host.clock.advanceBy(35_000);
    expect(boxKeys(device)).toEqual(["asystole"]);
    device.host.setPatient(monitoredPatient({ rhythm: SINUS_60 }));
    expect(device.runtime.snapshot().context.alarms.set.instances[0]?.status).toBe("latched");
    expect(boxKeys(device)).toEqual(["asystole"]);
    device.host.clock.advanceBy(60_000);
    expect(boxKeys(device)).toEqual(["asystole"]);
  });

  it("B8-ALM-205 B8-OPT-001 the Not Implemented notice stands after the alarm in the alarm area and does not change the light or the key", () => {
    const device = alarmDevice();
    const since = device.runtime.snapshot().context.alarms.set.instances[0]?.activeSinceMs ?? 0;
    touchAt(device, 484, 988);
    expect(boxKeys(device)).toEqual(["t1High", "notImplemented"]);
    expect(pauseKeyFill(device)).toBe(SCREEN_THEME.audioKeyAlarm);
    device.host.clock.advanceBy(since + 800 - device.host.clock.now());
    expect(lamp(device, "alarm_light_right").getAttribute("data-lit")).toBe("false");
  });
});
