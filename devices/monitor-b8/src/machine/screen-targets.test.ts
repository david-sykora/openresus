import { afterEach, describe, expect, it } from "vitest";

import { enabledTarget, focusAfterDetent, targetAt } from "../input/focus.js";
import { createRig, playedTones, withStartMode } from "./machine-rig.test-support.js";
import {
  ICON_SLOT_ID,
  PATIENT_BOX_ID,
  TIME_BOX_ID,
  mainScreenTargets,
  windowTargetId,
} from "./screen-targets.js";
import { waveformAreaOf } from "./selectors.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

/** A device on the normal screen with the instant start and the real targets of the main screen. */
function startOn(): MachineRig {
  const rig = createRig({ setup: withStartMode("instant") });
  rigs.push(rig);
  rig.send({ type: "press.power" });
  rig.take();
  return rig;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

const targets = mainScreenTargets();

/** The focus ids of the twelve menu-bar keys, left to right (B8-SCR-049 to B8-SCR-061). */
const KEY_ORDER = [
  "key.home",
  "key.alarmsSetup",
  "key.monitorSetup",
  "key.procedures",
  "key.dataPages",
  "key.trends",
  "key.printWaveforms",
  "key.freezeSnapshot",
  "key.nibpStart",
  "key.nibpAuto",
  "key.zeroAll",
  "key.audioPause",
] as const;

/** A point of the screen in logical px. */
interface Place {
  readonly x: number;
  readonly y: number;
}

/** Where the middle of a place of the screen is. */
const PLACES = {
  patientBox: { x: 1046, y: 55 },
  timeBox: { x: 1206, y: 55 },
  hr: { x: 1119, y: 214 },
  spo2: { x: 1119, y: 426 },
  co2: { x: 1119, y: 639 },
  temp: { x: 801, y: 851 },
  nibp: { x: 1119, y: 851 },
  iconSlot: { x: 80, y: 55 },
  messageBox1: { x: 240, y: 56 },
  emptyAlarmArea: { x: 700, y: 56 },
  ecg1Field: { x: 400, y: 150 },
  plethField: { x: 400, y: 420 },
  co2Field: { x: 400, y: 640 },
  emptySlot1: { x: 160, y: 851 },
  emptySlot2: { x: 480, y: 851 },
} as const;

function press(rig: MachineRig, place: Place): void {
  rig.send({ type: "touch.press", x: place.x, y: place.y });
}

function touch(rig: MachineRig, place: Place): void {
  press(rig, place);
  rig.send({ type: "touch.release", x: place.x, y: place.y });
}

function messageKeys(rig: MachineRig): readonly string[] {
  return rig.snapshot().context.messages.entries.map((entry) => entry.key);
}

describe("MonitorB8 focus targets of the main screen", () => {
  it("B8-SCR-088 the targets in the order of the knob: the patient box, the upper windows top to bottom, the lower windows left to right, the menu-bar keys left to right; the time box and the icon slot follow outside the order", () => {
    expect(targets.map((target) => [target.id, target.knob])).toEqual([
      [PATIENT_BOX_ID, true],
      [windowTargetId("hr"), true],
      [windowTargetId("spo2"), true],
      [windowTargetId("co2"), true],
      [windowTargetId("temp"), true],
      [windowTargetId("nibp"), true],
      ...KEY_ORDER.map((id): readonly [string, boolean] => [id, true]),
      [TIME_BOX_ID, false],
      [ICON_SLOT_ID, false],
    ]);
  });

  it("B8-SCR-088 the empty lower slots are no targets, a touch message box, waveform field or empty alarm area reaches none", () => {
    for (const place of [
      PLACES.emptySlot1,
      PLACES.emptySlot2,
      PLACES.messageBox1,
      PLACES.emptyAlarmArea,
      PLACES.ecg1Field,
      PLACES.plethField,
      PLACES.co2Field,
    ]) {
      expect(targetAt(targets, place.x, place.y)).toBeUndefined();
    }
  });

  it("B8-SCR-088 a place of the screen reaches its own target", () => {
    const idAt = (place: Place): string | undefined => targetAt(targets, place.x, place.y)?.id;
    expect(idAt(PLACES.patientBox)).toBe(PATIENT_BOX_ID);
    expect(idAt(PLACES.timeBox)).toBe(TIME_BOX_ID);
    expect(idAt(PLACES.hr)).toBe("window.hr");
    expect(idAt(PLACES.spo2)).toBe("window.spo2");
    expect(idAt(PLACES.co2)).toBe("window.co2");
    expect(idAt(PLACES.temp)).toBe("window.temp");
    expect(idAt(PLACES.nibp)).toBe("window.nibp");
    expect(idAt(PLACES.iconSlot)).toBe(ICON_SLOT_ID);
  });

  it("B8-SCR-088 the targets do not overlap: the middle of each reaches itself", () => {
    for (const target of targets) {
      const middle = {
        x: target.rect.x + target.rect.width / 2,
        y: target.rect.y + target.rect.height / 2,
      };
      expect(targetAt(targets, middle.x, middle.y)?.id).toBe(target.id);
    }
  });

  it("B8-SCR-088 from no focus the first detent clockwise focuses the patient box, then the windows down to NIBP, then the twelve keys, then it wraps; counter-clockwise from none goes to the audio pause key", () => {
    const order = [
      PATIENT_BOX_ID,
      "window.hr",
      "window.spo2",
      "window.co2",
      "window.temp",
      "window.nibp",
      ...KEY_ORDER,
    ];
    const visited = [focusAfterDetent(targets, undefined, 1)];
    while (visited.length <= order.length) {
      visited.push(focusAfterDetent(targets, visited.at(-1), 1));
    }
    expect(visited).toEqual([...order, PATIENT_BOX_ID]);
    expect(focusAfterDetent(targets, undefined, -1)).toBe("key.audioPause");
    expect(focusAfterDetent(targets, PATIENT_BOX_ID, -1)).toBe("key.audioPause");
  });

  it("B8-SCR-088 B8-SCR-026 the knob never lands on the time box or the icon slot, and a turn from the time box goes on to the patient box", () => {
    const rig = startOn();
    touch(rig, PLACES.timeBox);
    expect(rig.snapshot().context.focus).toBe(TIME_BOX_ID);
    rig.send({ type: "knob.rotate", delta: 1 });
    expect(rig.snapshot().context.focus).toBe(PATIENT_BOX_ID);
    for (let step = 0; step < 12; step += 1) {
      rig.send({ type: "knob.rotate", delta: 1 });
      expect([TIME_BOX_ID, ICON_SLOT_ID]).not.toContain(rig.snapshot().context.focus);
    }
  });

  it("B8-SCR-026 B8-SCR-013 B8-OPT-015 B8-OPT-016 a touch on the patient box or on the time box moves the focus to it at the press and shows the notice at the release", () => {
    for (const [place, id] of [
      [PLACES.patientBox, PATIENT_BOX_ID],
      [PLACES.timeBox, TIME_BOX_ID],
    ] as const) {
      const rig = startOn();
      press(rig, place);
      expect(rig.snapshot().context.focus).toBe(id);
      expect(messageKeys(rig)).toEqual([]);
      rig.send({ type: "touch.release", x: place.x, y: place.y });
      expect(messageKeys(rig)).toEqual(["notImplemented"]);
      expect(rig.snapshot().context.focus).toBe(id);
      rig.advance(2999);
      expect(messageKeys(rig)).toEqual(["notImplemented"]);
      rig.advance(1);
      expect(messageKeys(rig)).toEqual([]);
      expect(rig.snapshot().context.focus).toBe(id);
    }
  });

  it("B8-SCR-026 a release outside the box runs nothing: no notice, the focus stays on the box that took the press", () => {
    const rig = startOn();
    press(rig, PLACES.patientBox);
    rig.send({ type: "touch.release", x: PLACES.ecg1Field.x, y: PLACES.ecg1Field.y });
    expect(messageKeys(rig)).toEqual([]);
    expect(rig.snapshot().context.focus).toBe(PATIENT_BOX_ID);
  });

  it("B8-SCR-036 a touch on a waveform field has no effect: no focus, no notice, no tone", () => {
    const rig = startOn();
    for (const place of [PLACES.ecg1Field, PLACES.plethField, PLACES.co2Field]) {
      touch(rig, place);
    }
    expect(rig.snapshot().context.focus).toBeUndefined();
    expect(messageKeys(rig)).toEqual([]);
    expect(playedTones(rig.take())).toEqual([]);
  });

  it("B8-SCR-020 B8-OPT-009 a touch on a message box or on an empty part of the alarm area has no effect: the notice keeps its own 3.0 s and the focus stays", () => {
    const rig = startOn();
    touch(rig, PLACES.patientBox);
    rig.advance(1000);
    touch(rig, PLACES.messageBox1);
    touch(rig, PLACES.emptyAlarmArea);
    expect(rig.snapshot().context.focus).toBe(PATIENT_BOX_ID);
    expect(messageKeys(rig)).toEqual(["notImplemented"]);
    rig.advance(1999);
    expect(messageKeys(rig)).toEqual(["notImplemented"]);
    rig.advance(1);
    expect(messageKeys(rig)).toEqual([]);
  });

  it("B8-SCR-020 a touch on the icon slot asks for the Alarms Setup menu at its Audible & Visual tab, which opens with the focus on its first control, and shows no notice", () => {
    const slot = targets.find((target) => target.id === ICON_SLOT_ID);
    expect(slot?.select).toEqual({ type: "alarmsSetup.open" });
    const rig = startOn();
    press(rig, PLACES.iconSlot);
    expect(rig.snapshot().context.focus).toBe(ICON_SLOT_ID);
    rig.send({ type: "touch.release", x: PLACES.iconSlot.x, y: PLACES.iconSlot.y });
    expect(messageKeys(rig)).toEqual([]);
    expect(rig.snapshot().context.panel?.menu).toBe("alarmsSetup");
    expect(rig.snapshot().context.panel?.tab).toBe("audibleVisual");
    expect(rig.snapshot().context.focus).toBe("panel.control.activateAll");
  });

  it("B8-SCR-044 a touch on a parameter window moves the focus to it at the press and raises its open-menu event at the release, which opens its menu with the focus on its first enabled control (B8-NBP-070: the NIBP Auto button)", () => {
    const events = new Map(targets.map((target) => [target.id, target.select]));
    for (const id of ["hr", "spo2", "co2", "temp", "nibp"] as const) {
      expect(events.get(windowTargetId(id))).toEqual({ type: "window.open", window: id });
    }
    const rig = startOn();
    press(rig, PLACES.nibp);
    expect(rig.snapshot().context.focus).toBe("window.nibp");
    rig.send({ type: "touch.release", x: PLACES.nibp.x, y: PLACES.nibp.y });
    expect(messageKeys(rig)).toEqual([]);
    expect(rig.snapshot().context.panel?.menu).toBe("nibp");
    expect(rig.snapshot().context.focus).toBe("panel.control.nibpAuto");
  });

  it("B8-SCR-044 a touch on an empty lower slot has no effect", () => {
    const rig = startOn();
    touch(rig, PLACES.emptySlot1);
    touch(rig, PLACES.emptySlot2);
    expect(rig.snapshot().context.focus).toBeUndefined();
    expect(messageKeys(rig)).toEqual([]);
  });

  it("B8-SCR-088 a knob press on a focused box acts like a touch: the patient box shows the notice, a window raises its event", () => {
    const rig = startOn();
    rig.send({ type: "knob.rotate", delta: 1 });
    rig.send({ type: "knob.press" });
    expect(messageKeys(rig)).toEqual(["notImplemented"]);
    expect(enabledTarget(targets, rig.snapshot().context.focus)?.id).toBe(PATIENT_BOX_ID);
  });

  it("B8-SCR-089 B8-PWR-006 nothing is focused at the switch-on and the focus of the last session is gone after a switch-off", () => {
    const rig = startOn();
    expect(rig.snapshot().context.focus).toBeUndefined();
    touch(rig, PLACES.hr);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    expect(rig.snapshot().context.focus).toBeUndefined();
  });
});

describe("MonitorB8 waveform area of the machine", () => {
  it("OQ-1429 the sweeps start at the left edge at the instant the normal screen appears: at the press with the instant start, 81 s after it with the realistic start", () => {
    const instant = startOn();
    expect(waveformAreaOf(instant.snapshot().context).originMs).toBe(0);
    const realistic = createRig();
    rigs.push(realistic);
    realistic.advance(500);
    realistic.send({ type: "press.power" });
    expect(waveformAreaOf(realistic.snapshot().context).originMs).toBe(0);
    realistic.advance(80_999);
    expect(realistic.power()).toBe("starting");
    realistic.advance(1);
    expect(realistic.power()).toBe("on");
    expect(waveformAreaOf(realistic.snapshot().context).originMs).toBe(81_500);
  });

  it("OQ-1429 the Powering Down window does not restart the sweeps and a new switch-on does", () => {
    const rig = startOn();
    rig.advance(5000);
    rig.send({ type: "press.power" });
    rig.advance(10_000);
    expect(rig.power()).toBe("on");
    expect(waveformAreaOf(rig.snapshot().context).originMs).toBe(0);
    rig.send({ type: "press.power" });
    rig.send({ type: "press.power" });
    rig.advance(1000);
    rig.send({ type: "press.power" });
    expect(waveformAreaOf(rig.snapshot().context).originMs).toBe(16_000);
  });

  it("B8-SCR-033 the waveform area is x 0..958 and x 642..958 while a panel is open, from the panel flag of the machine", () => {
    const rig = startOn();
    expect(waveformAreaOf(rig.snapshot().context).area).toEqual({ left: 0, width: 959 });
    expect(waveformAreaOf({ ...rig.snapshot().context, panelOpen: true }).area).toEqual({
      left: 642,
      width: 317,
    });
  });
});
