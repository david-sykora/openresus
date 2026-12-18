import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { testMenus, valuesOf } from "../menus/test-menus.test-support.js";
import {
  EXIT,
  KEYS,
  PLACES,
  controlAt,
  eventsOf,
  focusOf,
  messageKeys,
  startOn,
  tabAt,
  touch,
} from "./panel.test-support.js";
import { waveformAreaOf } from "./selectors.js";

describe("MonitorB8 menu panel: opening, closing and replacing", () => {
  it("UI01 B8-SCR-050 B8-SCR-051 B8-SCR-053 B8-SCR-081 a release on Alarms Setup, Monitor Setup or Procedures opens that menu with the focus on its first control (the first bar of Alarm Limits)", () => {
    const expected = [
      ["alarmsSetup", "alarmsSetup", "panel.control.bar.hr"],
      ["monitorSetup", "monitorSetup", "panel.control.screenSetup"],
      ["procedures", "procedures", "panel.control.cardiacOutput"],
    ] as const;
    for (const [key, menu, focus] of expected) {
      const rig = startOn();
      touch(rig, entryOf(KEYS, key));
      expect(rig.snapshot().context.panel?.menu).toBe(menu);
      expect(focusOf(rig)).toBe(focus);
      expect(messageKeys(rig)).toEqual([]);
    }
  });

  it("UI01 B8-SCR-050 Alarms Setup opens at Alarm Limits, the icon slot at Audible & Visual", () => {
    const keyed = startOn();
    touch(keyed, KEYS.alarmsSetup);
    expect(keyed.snapshot().context.panel?.tab).toBe("alarmLimits");
    const slotted = startOn();
    touch(slotted, PLACES.iconSlot);
    expect(slotted.snapshot().context.panel?.tab).toBe("audibleVisual");
  });

  it("UI02 B8-SCR-044 a release on a parameter window opens its menu: HR the ECG menu, SpO2, CO2 (Airway Gas), temperature and NIBP", () => {
    const expected = [
      ["hr", "ecg"],
      ["spo2", "spo2"],
      ["co2", "co2"],
      ["temp", "temperature"],
      ["nibp", "nibp"],
    ] as const;
    for (const [window, menu] of expected) {
      const rig = startOn();
      touch(rig, entryOf(PLACES, window));
      expect(rig.snapshot().context.panel?.menu).toBe(menu);
    }
  });

  it("B8-SCR-052 B8-SCR-033 the waveform area is x 642..958 while a panel is open and the sweeps start again at the left edge when it opens and when it closes, not when another menu replaces it", () => {
    const rig = startOn();
    expect(waveformAreaOf(rig.snapshot().context)).toMatchObject({
      area: { left: 0, width: 959 },
      originMs: 0,
    });
    rig.advance(1000);
    touch(rig, KEYS.monitorSetup);
    expect(waveformAreaOf(rig.snapshot().context)).toMatchObject({
      area: { left: 642, width: 317 },
      originMs: 1000,
    });
    rig.advance(1000);
    touch(rig, KEYS.procedures);
    expect(waveformAreaOf(rig.snapshot().context).originMs).toBe(1000);
    rig.advance(500);
    touch(rig, EXIT);
    expect(waveformAreaOf(rig.snapshot().context)).toMatchObject({
      area: { left: 0, width: 959 },
      originMs: 2500,
    });
  });

  it("UI03 B8-SCR-077 B8-SCR-089 a release on Close closes the panel at once and the focus moves to the patient box", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    touch(rig, EXIT);
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(rig.snapshot().context.panelOpen).toBe(false);
    expect(focusOf(rig)).toBe("patientBox");
  });

  it("UI03 B8-SCR-049 B8-SCR-077 B8-SCR-089 a release on the Home key closes the panel, and B8-CTL-032 Escape does the same", () => {
    const rig = startOn();
    touch(rig, KEYS.procedures);
    touch(rig, KEYS.home);
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(focusOf(rig)).toBe("patientBox");
    touch(rig, KEYS.alarmsSetup);
    rig.send({ type: "key.home" });
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(focusOf(rig)).toBe("patientBox");
  });

  it("B8-SCR-049 B8-SCR-067 OQ-1432 with no panel open the Home key and Escape change nothing: the press moved the focus to the key and it stays there", () => {
    const rig = startOn();
    touch(rig, KEYS.home);
    expect(focusOf(rig)).toBe("key.home");
    rig.send({ type: "key.home" });
    expect(focusOf(rig)).toBe("key.home");
    expect(messageKeys(rig)).toEqual([]);
  });

  it("B8-SCR-089 B8-SCR-077 the focus outline stays on the patient box after a panel closed, with no timeout (OQ-1069)", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    touch(rig, EXIT);
    rig.advance(600_000);
    expect(focusOf(rig)).toBe("patientBox");
  });

  it("UI04 B8-SCR-090 a release on another menu key or on a parameter window opens that menu in place of the open one", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    touch(rig, KEYS.procedures);
    expect(rig.snapshot().context.panel?.menu).toBe("procedures");
    touch(rig, PLACES.hr);
    expect(rig.snapshot().context.panel?.menu).toBe("ecg");
    touch(rig, KEYS.alarmsSetup);
    expect(rig.snapshot().context.panel?.menu).toBe("alarmsSetup");
    touch(rig, PLACES.nibp);
    expect(rig.snapshot().context.panel?.menu).toBe("nibp");
    touch(rig, PLACES.iconSlot);
    expect(rig.snapshot().context.panel).toMatchObject({
      menu: "alarmsSetup",
      tab: "audibleVisual",
    });
  });

  it("B8-SCR-090 OQ-1432 the key of the open menu and the window of the open menu leave it open unchanged", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    touch(rig, tabAt(1));
    const before = rig.snapshot().context.panel;
    touch(rig, KEYS.monitorSetup);
    expect(rig.snapshot().context.panel).toBe(before);
    expect(focusOf(rig)).toBe("key.monitorSetup");
    touch(rig, PLACES.temp);
    const temperature = rig.snapshot().context.panel;
    touch(rig, PLACES.temp);
    expect(rig.snapshot().context.panel).toBe(temperature);
  });

  it("B8-SCR-090 B8-OPT-018 a touch on a message box or on the waveform area has no effect while a panel is open; the panel and the focus stay", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    const before = rig.snapshot().context;
    touch(rig, PLACES.messageBox);
    touch(rig, PLACES.waveform);
    expect(rig.snapshot().context.panel).toBe(before.panel);
    expect(focusOf(rig)).toBe(before.focus);
    expect(messageKeys(rig)).toEqual([]);
  });

  it("B8-SCR-091 a panel has no timeout: it is still open an hour later", () => {
    const rig = startOn();
    touch(rig, KEYS.procedures);
    rig.advance(3_600_000);
    expect(rig.snapshot().context.panel?.menu).toBe("procedures");
  });

  it("UI12 B8-SCR-092 a switch-off closes the panel and the next switch-on shows the main screen with nothing focused", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("poweringDown");
    expect(rig.snapshot().context.panel?.menu).toBe("monitorSetup");
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("standby");
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(rig.snapshot().context.panelOpen).toBe(false);
    rig.send({ type: "press.power" });
    expect(rig.power()).toBe("on");
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(focusOf(rig)).toBeUndefined();
  });

  it("B8-PWR-020 an open menu stays open under the Powering Down window and its input keeps working; the window ending leaves it open", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    rig.send({ type: "press.power" });
    touch(rig, tabAt(1));
    expect(rig.snapshot().context.panel?.tab).toBe("defaultsService");
    rig.advance(10_000);
    expect(rig.power()).toBe("on");
    expect(rig.snapshot().context.panel?.menu).toBe("monitorSetup");
  });

  it("UI12 a loss of mains closes the panel as a switch-off does", () => {
    const rig = startOn();
    touch(rig, KEYS.procedures);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    expect(rig.power()).toBe("powerFail");
    expect(rig.snapshot().context.panel).toBeUndefined();
  });
});

describe("MonitorB8 menu panel: the keys and the entry points act as without a panel", () => {
  const NOTICE_KEYS = [
    ["B8-OPT-010", "dataPages"],
    ["B8-OPT-011", "trends"],
    ["B8-OPT-012", "printWaveforms"],
    ["B8-OPT-013", "freezeSnapshot"],
    ["B8-OPT-014", "zeroAll"],
  ] as const;

  for (const [id, key] of NOTICE_KEYS) {
    it(`${id} UI13 B8-SCR-090 the ${key} key shows the notice with and without an open panel, keeps the state and the panel, and takes the focus`, () => {
      const plain = startOn();
      touch(plain, entryOf(KEYS, key));
      expect(messageKeys(plain)).toEqual(["notImplemented"]);
      expect(plain.snapshot().context.panel).toBeUndefined();
      expect(focusOf(plain)).toBe(`key.${key}`);
      const paneled = startOn();
      touch(paneled, KEYS.monitorSetup);
      const panel = paneled.snapshot().context.panel;
      touch(paneled, entryOf(KEYS, key));
      expect(messageKeys(paneled)).toEqual(["notImplemented"]);
      expect(paneled.snapshot().context.panel).toBe(panel);
      expect(focusOf(paneled)).toBe(`key.${key}`);
    });
  }

  it("B8-OPT-015 B8-OPT-016 UI13 the patient box and the time box show the notice with a panel open, which stays", () => {
    for (const place of [PLACES.patientBox, PLACES.timeBox]) {
      const rig = startOn();
      touch(rig, KEYS.procedures);
      const panel = rig.snapshot().context.panel;
      touch(rig, place);
      expect(messageKeys(rig)).toEqual(["notImplemented"]);
      expect(rig.snapshot().context.panel).toBe(panel);
    }
  });

  it("B8-OPT-017 Home, Alarms Setup, Monitor Setup, Procedures, the NIBP keys and the audio pause key never show the notice, with and without a panel", () => {
    for (const key of [
      "home",
      "alarmsSetup",
      "monitorSetup",
      "procedures",
      "nibpStart",
      "nibpAuto",
      "audioPause",
    ] as const) {
      const plain = startOn();
      touch(plain, entryOf(KEYS, key));
      expect(messageKeys(plain)).toEqual([]);
      const paneled = startOn();
      touch(paneled, KEYS.procedures);
      touch(paneled, entryOf(KEYS, key));
      expect(messageKeys(paneled)).toEqual([]);
    }
  });

  it("B8-SCR-058 B8-SCR-059 B8-SCR-061 B8-SCR-090 the NIBP keys and the audio pause key raise their events, with the panel open too, and the panel stays", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    const panel = rig.snapshot().context.panel;
    touch(rig, KEYS.nibpStart);
    touch(rig, KEYS.nibpAuto);
    touch(rig, KEYS.audioPause);
    expect(eventsOf(rig, "nibp.startKey")).toHaveLength(1);
    expect(eventsOf(rig, "nibp.autoKey")).toHaveLength(1);
    expect(eventsOf(rig, "audio.pauseKey")).toHaveLength(1);
    expect(rig.snapshot().context.panel).toBe(panel);
  });

  it("B8-SCR-067 B8-SCR-080 a key acts on release: the press moves the focus to it and runs nothing, a release elsewhere does nothing", () => {
    const rig = startOn();
    rig.send({ type: "touch.press", x: KEYS.procedures.x, y: KEYS.procedures.y });
    expect(focusOf(rig)).toBe("key.procedures");
    expect(rig.snapshot().context.panel).toBeUndefined();
    rig.send({ type: "touch.release", x: KEYS.trends.x, y: KEYS.trends.y });
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(messageKeys(rig)).toEqual([]);
    expect(focusOf(rig)).toBe("key.procedures");
  });

  it("B8-SCR-062 a touch in a gap between two keys, above the keys or below them has no effect", () => {
    const rig = startOn();
    for (const point of [
      { x: 104, y: 988 },
      { x: 214, y: 988 },
      { x: 324, y: 988 },
      { x: 55, y: 957 },
      { x: 55, y: 1020 },
      { x: 1178, y: 988 },
    ]) {
      touch(rig, point);
    }
    expect(focusOf(rig)).toBeUndefined();
    expect(messageKeys(rig)).toEqual([]);
    expect(rig.snapshot().context.panel).toBeUndefined();
  });
});

describe("MonitorB8 menu panel: the drop-down list and the spinner in the machine", () => {
  const menus = testMenus(valuesOf({ list: 1, spinner: 1, volume: 0 }));
  const openTest = (): ReturnType<typeof startOn> => {
    const rig = startOn(menus);
    rig.send({ type: "panel.open", menu: "test" });
    return rig;
  };

  it("UI05 B8-SCR-083 a release on a drop-down list opens it and the focus stays on the field", () => {
    const rig = openTest();
    touch(rig, controlAt(72, 0));
    expect(rig.snapshot().context.panel).toMatchObject({
      mode: "list",
      control: "list",
      highlight: 1,
    });
    expect(focusOf(rig)).toBe("panel.control.list");
  });

  it("UI06 B8-SCR-087 B8-SCR-078 a release on a row applies its value at once and closes the list", () => {
    const rig = openTest();
    touch(rig, controlAt(72, 0));
    // The list opens at its current value, row 1, as the first visible row (B8-SCR-086): place 3 is row 4.
    touch(rig, { x: 72 + 63, y: 280 + 29 + 58 * 3 });
    expect(rig.snapshot().context.panel?.mode).toBe("panel");
    expect(rig.events).toContainEqual({ type: "panel.valueSet", control: "list", value: 4 });
    expect(focusOf(rig)).toBe("panel.control.list");
  });

  it("UI07 B8-SCR-087 OQ-1432 a release outside the list closes it without a change, and does not act on what is under it", () => {
    const rig = openTest();
    touch(rig, controlAt(72, 0));
    touch(rig, controlAt(372, 5));
    expect(rig.snapshot().context.panel?.mode).toBe("panel");
    expect(eventsOf(rig, "panel.valueSet")).toEqual([]);
    expect(messageKeys(rig)).toEqual([]);
    expect(focusOf(rig)).toBe("panel.control.list");
  });

  it("B8-SCR-087 OQ-1432 while a list is open the other controls and the tabs take no input and a key other than Home closes the list only", () => {
    const rig = openTest();
    touch(rig, controlAt(72, 0));
    touch(rig, tabAt(1));
    expect(rig.snapshot().context.panel).toMatchObject({ mode: "panel", tab: "controls" });
    touch(rig, controlAt(72, 0));
    touch(rig, KEYS.dataPages);
    expect(rig.snapshot().context.panel?.mode).toBe("panel");
    expect(messageKeys(rig)).toEqual([]);
  });

  it("B8-SCR-087 a scroll arrow scrolls the list one row, a release on the scroll bar between the arrows does nothing but close nothing", () => {
    const rig = openTest();
    touch(rig, controlAt(72, 0));
    expect(rig.snapshot().context.panel).toMatchObject({ mode: "list", scroll: 1 });
    touch(rig, { x: 72 + 158 - 22, y: 280 + 290 - 22 });
    expect(rig.snapshot().context.panel).toMatchObject({ mode: "list", scroll: 2 });
    touch(rig, { x: 72 + 158 - 22, y: 280 + 22 });
    expect(rig.snapshot().context.panel).toMatchObject({ mode: "list", scroll: 1 });
  });

  it("B8-SCR-087 B8-CTL-036 in an open list a knob detent moves the highlight and a press applies it and closes the list", () => {
    const rig = openTest();
    rig.send({ type: "knob.press" });
    expect(rig.snapshot().context.panel?.mode).toBe("list");
    rig.send({ type: "knob.rotate", delta: 1 });
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.panel?.highlight).toBe(3);
    rig.send({ type: "knob.press" });
    expect(rig.snapshot().context.panel?.mode).toBe("panel");
    expect(rig.events).toContainEqual({ type: "panel.valueSet", control: "list", value: 3 });
    expect(focusOf(rig)).toBe("panel.control.list");
  });

  it("UI11 B8-SCR-092 Home closes an open list and the panel; the values applied before stay", () => {
    const rig = openTest();
    touch(rig, controlAt(72, 0));
    touch(rig, { x: 72 + 63, y: 280 + 29 + 58 * 2 });
    touch(rig, controlAt(72, 0));
    touch(rig, KEYS.home);
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(focusOf(rig)).toBe("patientBox");
    expect(eventsOf(rig, "panel.valueSet")).toHaveLength(1);
  });

  it("B8-SCR-085 OQ-1432 a release on the left or the right half of a spinner steps its value once down or up, with the focus on the spinner", () => {
    const rig = openTest();
    touch(rig, { x: 72 + 20, y: controlAt(72, 1).y });
    expect(rig.events).toContainEqual({ type: "panel.valueSet", control: "spinner", value: 0 });
    touch(rig, { x: 72 + 140, y: controlAt(72, 1).y });
    expect(rig.events).toContainEqual({ type: "panel.valueSet", control: "spinner", value: 2 });
    expect(focusOf(rig)).toBe("panel.control.spinner");
    expect(rig.snapshot().context.panel?.mode).toBe("panel");
  });

  it("UI08 UI09 B8-SCR-085 a knob press on a spinner enters the edit state and each detent steps the value, clockwise up", () => {
    const rig = openTest();
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(focusOf(rig)).toBe("panel.control.spinner");
    rig.send({ type: "knob.press" });
    expect(rig.snapshot().context.panel).toMatchObject({ mode: "edit", control: "spinner" });
    rig.send({ type: "knob.rotate", delta: 1 });
    rig.send({ type: "knob.rotate", delta: -1 });
    expect(eventsOf(rig, "panel.valueSet")).toEqual([
      { type: "panel.valueSet", control: "spinner", value: 2 },
      { type: "panel.valueSet", control: "spinner", value: 0 },
    ]);
    expect(focusOf(rig)).toBe("panel.control.spinner");
  });

  it("UI10 B8-SCR-085 a knob press leaves the edit state", () => {
    const rig = openTest();
    rig.send({ type: "knob.rotate", delta: 1 });
    rig.send({ type: "knob.press" });
    rig.send({ type: "knob.press" });
    expect(rig.snapshot().context.panel?.mode).toBe("panel");
  });

  it("UI10 B8-SCR-085 OQ-1432 any touch leaves the edit state and then acts normally: a touch on a button shows its notice", () => {
    const rig = openTest();
    rig.send({ type: "knob.rotate", delta: 1 });
    rig.send({ type: "knob.press" });
    rig.send({ type: "touch.press", x: PLACES.waveform.x, y: PLACES.waveform.y });
    expect(rig.snapshot().context.panel?.mode).toBe("panel");
    rig.send({ type: "touch.release", x: PLACES.waveform.x, y: PLACES.waveform.y });
    rig.send({ type: "knob.press" });
    expect(rig.snapshot().context.panel?.mode).toBe("edit");
    touch(rig, controlAt(372, 5));
    expect(rig.snapshot().context.panel?.mode).toBe("panel");
    expect(messageKeys(rig)).toEqual(["notImplemented"]);
  });

  it("B8-SCR-078 a release on a check box or a radio button sets its value at once", () => {
    const rig = openTest();
    touch(rig, controlAt(372, 0));
    touch(rig, controlAt(372, 2));
    expect(eventsOf(rig, "panel.valueSet")).toEqual([
      { type: "panel.valueSet", control: "check", value: 1 },
      { type: "panel.valueSet", control: "mode", value: 1 },
    ]);
  });

  it("B8-SCR-077 OQ-1432 a submenu opens with Previous Menu, which returns to the parent page with the same tab and the focus on the button; Close then closes", () => {
    const rig = openTest();
    touch(rig, tabAt(1));
    touch(rig, tabAt(0));
    touch(rig, controlAt(372, 3));
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "sub", openedBy: "open" });
    expect(focusOf(rig)).toBe("panel.control.inner");
    touch(rig, EXIT);
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "test", tab: "controls" });
    expect(focusOf(rig)).toBe("panel.control.open");
    touch(rig, EXIT);
    expect(rig.snapshot().context.panel).toBeUndefined();
  });

  it("B8-SCR-092 a list that is open when another menu replaces the panel ends with it", () => {
    const rig = openTest();
    touch(rig, controlAt(72, 0));
    expect(rig.snapshot().context.panel?.mode).toBe("list");
    rig.send({ type: "panel.open", menu: "bare" });
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "bare", mode: "panel" });
  });
});

/** A rectangle of the screen written as `x a..b, y c..d`, both ends inclusive. */
interface Area {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

/** What a touch on the main screen reaches, from 02 and 11 (B8-SCR-020, B8-SCR-021, B8-SCR-044, B8-SCR-049 to B8-SCR-061). */
const TOUCHABLE: readonly Area[] = [
  { x0: 961, x1: 1132, y0: 7, y1: 103 },
  { x0: 1136, x1: 1276, y0: 7, y1: 103 },
  { x0: 0, x1: 162, y0: 0, y1: 106 },
  { x0: 961, x1: 1277, y0: 108, y1: 320 },
  { x0: 961, x1: 1277, y0: 321, y1: 532 },
  { x0: 961, x1: 1277, y0: 533, y1: 745 },
  { x0: 644, x1: 958, y0: 747, y1: 955 },
  { x0: 961, x1: 1277, y0: 747, y1: 955 },
  ...[
    [10, 100],
    [107, 210],
    [217, 319],
    [329, 429],
    [434, 533],
    [540, 640],
    [648, 751],
    [754, 857],
    [863, 966],
    [969, 1071],
    [1074, 1177],
    [1182, 1273],
  ].map(([x0, x1]): Area => ({ x0: x0 ?? 0, x1: x1 ?? 0, y0: 958, y1: 1019 })),
];

function inside(area: Area, x: number, y: number): boolean {
  return x >= area.x0 && x <= area.x1 && y >= area.y0 && y <= area.y1;
}

describe("MonitorB8 touch outside every element", () => {
  it("B8-CTL-024 B8-OPT-018 B8-OPT-009 a touch on any point of the main screen that is not an element of 02 does nothing: no focus, no panel, no notice, no tone", () => {
    const rig = startOn();
    rig.take();
    let touched = 0;
    for (let y = 0; y < 1024; y += 12) {
      for (let x = 0; x < 1280; x += 12) {
        if (!TOUCHABLE.some((area) => inside(area, x, y))) {
          touch(rig, { x, y });
          touched += 1;
        }
      }
    }
    expect(touched).toBeGreaterThan(5000);
    expect(focusOf(rig)).toBeUndefined();
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(messageKeys(rig)).toEqual([]);
    expect(rig.take()).toEqual([]);
  });

  it("B8-CTL-024 B8-SCR-090 with Monitor Setup open a touch inside the panel that is no tab, button or exit key does nothing: the panel and the focus stay", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    const before = rig.snapshot().context;
    const elements: readonly Area[] = [
      { x0: 6, x1: 321, y0: 147, y1: 201 },
      { x0: 72, x1: 229, y0: 222, y1: 279 },
      { x0: 72, x1: 229, y0: 300, y1: 357 },
      { x0: 72, x1: 229, y0: 377, y1: 434 },
      { x0: 72, x1: 229, y0: 455, y1: 512 },
      { x0: 72, x1: 229, y0: 610, y1: 667 },
      { x0: 72, x1: 229, y0: 687, y1: 744 },
      { x0: 372, x1: 529, y0: 222, y1: 279 },
      { x0: 372, x1: 529, y0: 300, y1: 357 },
      { x0: 372, x1: 529, y0: 377, y1: 434 },
      { x0: 467, x1: 624, y0: 885, y1: 945 },
    ];
    for (let y = 108; y < 956; y += 10) {
      for (let x = 6; x < 640; x += 10) {
        if (!elements.some((area) => inside(area, x, y))) {
          touch(rig, { x, y });
        }
      }
    }
    expect(rig.snapshot().context.panel).toBe(before.panel);
    expect(focusOf(rig)).toBe(before.focus);
    expect(messageKeys(rig)).toEqual([]);
  });
});
