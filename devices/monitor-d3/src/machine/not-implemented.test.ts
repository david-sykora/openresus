import { afterEach, describe, expect, it } from "vitest";

import type { MonitorD3Mode } from "@openresus/protocol";

import { catalogueNode } from "../catalogue.test-support.js";
import { DEVICE_TARGETS } from "../cursor/cursor-targets.js";
import { FRONT_CONTROLS } from "../front-panel/controls.js";
import { DEVICE_MENUS } from "../menus/device-menus.js";
import { TEST_MENUS, testView } from "../menus/test-menus.test-support.js";
import { NO_MESSAGE_INPUTS, selectMessages } from "../messages/message-model.js";
import { bottomRowFor, topRowFor } from "../screen/main-screen-model.js";
import { translator } from "../screen/screen.test-support.js";
import { alarmDriveOf, NO_ALARM } from "./alarm-drive.js";
import { KEY_IDS } from "./events.js";
import { softKeySlotsOf } from "./input-selectors.js";
import { createRig } from "./machine-rig.test-support.js";
import { quietCo2 } from "./monitoring.test-support.js";
import { dateTimeTextOf, modeOf, noticeShown } from "./selectors.js";
import {
  cursorOf,
  focusPanelItem,
  openMainMenu,
  panelOf,
  profileWith,
  press,
  pressPanelItem,
  runningOn,
  tap,
  toneCount,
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
  quietCo2(rig);
  rigs.push(rig);
  return rig;
}

/** Everything the device shows on its screen in a language: the screen, message, soft-key and menu texts (the setup labels are the instructor's form). */
function screenTexts(locale: "en" | "cs" | "uk", without: readonly string[] = []): string {
  const skip = (key: string, value: unknown): unknown =>
    without.includes(key) ? undefined : value;
  return ["screen", "msg", "softkey", "menu"]
    .map((group) => JSON.stringify(catalogueNode(locale, `device.monitorD3.${group}`), skip))
    .join(" ");
}

/** A device that has just been switched on and is in its start-up, with mains on. */
function startingRig(): MachineRig {
  const rig = createRig({ setup: profileWith() });
  rigs.push(rig);
  rig.send({ type: "modeKnob.turn", position: "monitor" });
  return rig;
}

/** The text of the prompt area now. */
function prompt(rig: MachineRig): string | undefined {
  return bottomRowFor(rig.snapshot(), rig.clock.now(), translator("en")).prompt;
}

describe("MonitorD3 Not Implemented notice: look, time and rules", () => {
  it("D3-OPT-001 the text Not Implemented is in the prompt area of the bottom row on one line, from the catalogue key notImplemented", () => {
    const rig = running("monitor");
    expect(prompt(rig)).toBeUndefined();
    tap(rig, "soft1");
    expect(prompt(rig)).toBe("Not Implemented");
    expect(prompt(rig)?.includes("\n")).toBe(false);
    const row = bottomRowFor(rig.snapshot(), rig.clock.now(), translator("en"));
    expect(row.softLabels.map((label) => label.kind)).toEqual(["text", "text", "text"]);
  });

  it("D3-OPT-001 the text follows the screen language", () => {
    const rig = running("monitor", { language: "cs" });
    tap(rig, "soft1");
    expect(bottomRowFor(rig.snapshot(), rig.clock.now(), translator("cs")).prompt).toBe(
      "Neimplementováno",
    );
  });

  it("D3-OPT-002 NI08 the notice replaces the prompts of 04 and a mark; their own timers run on", () => {
    const rig = running("monitor");
    const entries = [{ key: "learningEcg", startedAt: rig.clock.now() }];
    const places = (): string | undefined =>
      selectMessages(rig.snapshot(), { ...NO_MESSAGE_INPUTS, prompts: entries }, rig.clock.now())
        .promptArea?.source;
    expect(places()).toBe("prompt");
    tap(rig, "soft1");
    expect(places()).toBe("notice");
    rig.advance(3000);
    expect(places()).toBe("prompt");
  });

  it("D3-OPT-003 NI07 the notice goes 3.0 s after its last trigger: 2999 ms still, 3000 ms gone, and the prompt area shows what applies then", () => {
    const rig = running("monitor");
    tap(rig, "soft2");
    rig.advance(2999);
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(1);
    expect(noticeShown(rig.snapshot())).toBe(false);
    expect(prompt(rig)).toBeUndefined();
  });

  it("D3-OPT-004 NI06 a new trigger restarts the 3.0 s and there is never more than one notice", () => {
    const rig = running("monitor");
    tap(rig, "soft1");
    rig.advance(2000);
    tap(rig, "soft2");
    rig.advance(2999);
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(1);
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-OPT-005 NI01 the notice plays no tone of its own, sends no device action, writes nothing to the run record and does not run the function of the control", () => {
    const rig = running("monitor");
    const sent = rig.actions.length;
    const plays = rig.sound.plays.length;
    tap(rig, "soft1");
    expect(rig.actions).toHaveLength(sent);
    expect(rig.sound.plays.slice(plays).map((play) => play.id)).toEqual(["tone-key"]);
    expect(softKeySlotsOf(rig.snapshot())[0].labelKey).toBe("device.monitorD3.softkey.freeze");
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-OPT-005 an open panel or dialog is not closed or changed by the notice", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    const panel = rig.snapshot().context.panel;
    tap(rig, "soft1");
    expect(rig.snapshot().context.panel).toBe(panel);
    const asking = running("monitor", { therapyAccess: "confirmed" });
    asking.send({ type: "modeKnob.turn", position: "manual" });
    const dialog = asking.snapshot().context.dialog;
    asking.send({ type: "notice.show" });
    expect(asking.snapshot().context.dialog).toBe(dialog);
  });

  it("D3-OPT-006 the notice is not an alarm: no alarm area, no lamp, no Alarm Pause backlight, and Alarm Pause does not affect it", () => {
    const rig = running("monitor");
    const before = alarmDriveOf(rig.snapshot());
    // The unconnected patient holds the low technical alarm ECG Lead Off (D3-ALM-070); the notice adds nothing to it.
    expect(before).toEqual({
      ...NO_ALARM,
      audible: "low",
      lamp: { colour: "yellow", flashing: false },
    });
    tap(rig, "soft1");
    const top = topRowFor(rig.snapshot(), rig.clock.now(), translator("en"));
    expect(top.phys).toBeUndefined();
    expect(top.tech).toEqual({ text: "ECG Lead Off", look: "box", level: "low" });
    expect(alarmDriveOf(rig.snapshot())).toEqual(before);
    tap(rig, "alarmPause");
    expect(noticeShown(rig.snapshot())).toBe(true);
  });

  it("D3-OPT-007 NI08 the notice is non-modal: every input acts as without it and none ends it early", () => {
    const rig = running("monitor");
    tap(rig, "soft1");
    turn(rig, 1);
    expect(cursorOf(rig)).toBe("dateTime");
    tap(rig, "lead");
    tap(rig, "gain");
    rig.send({ type: "server.setBattery", level: 50, source: "instructor" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(noticeShown(rig.snapshot())).toBe(true);
    tap(rig, "menu");
    expect(panelOf(rig)).toBe("main");
    expect(noticeShown(rig.snapshot())).toBe(true);
  });

  it("D3-OPT-008 the triggering press plays tone-key once at the key volume and the notice adds no sound", () => {
    const rig = running("monitor", { keyVolume: 6 });
    const plays = rig.sound.plays.length;
    tap(rig, "soft1");
    expect(rig.sound.plays.slice(plays)).toEqual([{ id: "tone-key", volume: 6 }]);
  });
});

describe("MonitorD3 Not Implemented notice: availability", () => {
  it("D3-OPT-009 NI09 the turn to off ends the notice at once and it is not shown again after a cancelled switch-off", () => {
    const rig = running("monitor");
    tap(rig, "soft1");
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(noticeShown(rig.snapshot())).toBe(false);
    rig.advance(2000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-OPT-009 NI09 a loss of all power ends the notice", () => {
    const rig = running("monitor");
    tap(rig, "soft1");
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-OPT-009 NI10 a trigger while the device starts or switches off shows no notice and the process continues", () => {
    const starting = startingRig();
    starting.send({ type: "notice.show" });
    starting.send({ type: "press.soft1" });
    expect(noticeShown(starting.snapshot())).toBe(false);
    expect(starting.snapshot().matches("starting")).toBe(true);
    const closing = running("monitor");
    closing.send({ type: "modeKnob.turn", position: "off" });
    closing.send({ type: "notice.show" });
    closing.send({ type: "press.soft1" });
    expect(noticeShown(closing.snapshot())).toBe(false);
    expect(closing.snapshot().matches("shuttingDown")).toBe(true);
  });

  it("D3-OPT-009 the notice is available from the main screen of the start-up, the lamp test included", () => {
    const rig = startingRig();
    rig.advance(2500);
    expect(rig.snapshot().matches({ on: { phase: "lampTest" } })).toBe(true);
    tap(rig, "soft1");
    expect(noticeShown(rig.snapshot())).toBe(true);
  });

  it("D3-OPT-010 D3-OPT-011 KN09 an inactive key in AED mode and a blank soft key do nothing, and the High Contrast and voice volume soft keys of the AED show no notice", () => {
    const rig = running("aed");
    const plays = rig.sound.plays.length;
    for (const key of ["lead", "nibp", "alarmPause", "menu", "soft1"] as const) {
      tap(rig, key);
    }
    expect(noticeShown(rig.snapshot())).toBe(false);
    expect(rig.sound.plays).toHaveLength(plays);
    // `soft2` (High Contrast) and `soft3` (voice volume) have functions in AED mode (06); neither is the notice.
    tap(rig, "soft2");
    tap(rig, "soft3");
    expect(noticeShown(rig.snapshot())).toBe(false);
    const monitor = running("monitor");
    tap(monitor, "soft3");
    // D3-ALM-160: `soft3` of Monitor mode is `Alarm Reset`, a function of its own: no notice, the key tone.
    expect(noticeShown(monitor.snapshot())).toBe(false);
    expect(tones(monitor)).toHaveLength(1);
  });

  it("D3-OPT-011 in AED mode no entry point is reachable; a notice started before the change to AED runs out its 3.0 s", () => {
    const rig = running("monitor");
    tap(rig, "soft2");
    rig.advance(1000);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(1999);
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(1);
    expect(noticeShown(rig.snapshot())).toBe(false);
    expect(
      DEVICE_TARGETS({ ...testView("aed") }).map((target) => target.select?.type),
    ).not.toContain("panel.open");
  });
});

describe("MonitorD3 Not Implemented notice: entry points of the main screen", () => {
  it("D3-OPT-012 NI01 Freeze: the notice, no menu, the label stays and an open panel stays", () => {
    const rig = running("monitor");
    tap(rig, "soft1");
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(panelOf(rig)).toBeUndefined();
    expect(softKeySlotsOf(rig.snapshot())[0].labelKey).toBe("device.monitorD3.softkey.freeze");
    openMainMenu(rig);
    tap(rig, "soft1");
    expect(panelOf(rig)).toBe("main");
  });

  it("D3-OPT-013 NI02 Trends: the notice, no menu, the label stays", () => {
    const rig = running("monitor");
    tap(rig, "soft2");
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(panelOf(rig)).toBeUndefined();
    expect(softKeySlotsOf(rig.snapshot())[1].labelKey).toBe("device.monitorD3.softkey.trends");
  });

  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-OPT-014 NI03 a knob press on the focused date and time in %s mode shows the notice; the clock never changes",
    (mode) => {
      const rig = running(mode);
      focusDateTime(rig);
      const text = dateTimeTextOf(rig.snapshot(), rig.clock.now());
      press(rig);
      expect(noticeShown(rig.snapshot())).toBe(true);
      expect(dateTimeTextOf(rig.snapshot(), rig.clock.now())).toBe(text);
      expect(rig.snapshot().context.edit).toBeUndefined();
      expect(rig.snapshot().context.dialog).toBeUndefined();
    },
  );

  it("D3-OPT-014 AED mode has no date and time to focus", () => {
    const rig = running("aed");
    turn(rig, 1);
    turn(rig, 1);
    expect(cursorOf(rig)).not.toBe("dateTime");
  });

  it("D3-OPT-060 D3-OPT-061 D3-OPT-062 NI05 a control of a menu that its owner marks notice shows it: the setting and the state do not change, the panel stays", () => {
    const rig = running("monitor", {}, { menus: TEST_MENUS });
    rig.send({ type: "panel.open", menu: "root" });
    focusPanelItem(rig, "marked");
    const settings = rig.snapshot().context.traineeSettings;
    press(rig);
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(panelOf(rig)).toBe("root");
    expect(rig.snapshot().context.traineeSettings).toBe(settings);
    expect(rig.snapshot().context.panel?.edit).toBeUndefined();
  });
});

/** Turns the knob to the date and time. */
function focusDateTime(rig: MachineRig): void {
  for (let count = 0; count < 20 && cursorOf(rig) !== "dateTime"; count += 1) {
    turn(rig, 1);
  }
}

describe("MonitorD3 Not Implemented notice: what never shows it", () => {
  it.each(["monitor", "manual", "pacer", "aed"] as const)(
    "D3-OPT-022 in %s mode none of the controls of the list shows the notice itself: every key, the mode knob and a knob press on each element but the date and time",
    (mode: MonitorD3Mode) => {
      const rig = running(mode);
      const keys = KEY_IDS.filter(
        (key) => !(mode === "monitor" && (key === "soft1" || key === "soft2")),
      );
      for (const key of keys) {
        tap(rig, key);
        expect(noticeShown(rig.snapshot()), `${mode} ${key}`).toBe(false);
        if (
          rig.snapshot().context.panel !== undefined ||
          rig.snapshot().context.panel === undefined
        ) {
          rig.send({ type: "dialog.close" });
        }
      }
      for (let step = 0; step < 14; step += 1) {
        turn(rig, 1);
        const id = cursorOf(rig);
        if (id === "dateTime") {
          continue;
        }
        press(rig);
        expect(noticeShown(rig.snapshot()), `${mode} ${id ?? "none"}`).toBe(false);
        if (rig.snapshot().context.panel !== undefined) {
          tap(rig, "menu");
        }
        if (rig.snapshot().context.edit !== undefined) {
          tap(rig, "gain");
        }
      }
      rig.send({ type: "modeKnob.turn", position: "off" });
      expect(noticeShown(rig.snapshot())).toBe(false);
    },
  );

  it("D3-OPT-062 D3-OPT-060 the only button items that produce the notice are the twelve leaves of 11, the two ECG leaves of 04 (`Arrh. Alarm >>`, `Calibrate`), the `Arrh. Alarm >>` of `Alarm Setup`, the five CO2 `Others` leaves of 04, the date and time and the two soft keys", () => {
    const view = testView("monitor");
    const producers: string[] = [];
    for (const definition of DEVICE_MENUS.values()) {
      for (const item of definition.items) {
        if (item.kind === "button" && item.action.type === "run") {
          const run = item.action.run(view);
          if (run.events.some((event) => event.type === "notice.show")) {
            producers.push(`${definition.id}.${item.id}`);
          }
        }
      }
    }
    expect(producers.sort()).toEqual(
      [
        "main.userTest",
        "main.patientDemographics",
        "review.reviewEvents",
        "review.trends",
        "review.cprEventReview",
        "others.configuration",
        "others.archives",
        "others.recordSetup",
        "others.maintenance",
        "others.waves",
        "others.networkConnection",
        "others.eventSummary",
        "alarmSetup.arrhAlarm",
        "arrhythmia.arrhAlarm",
        "ecgOthers.calibrate",
        "co2Others.autoStandby",
        "co2Others.o2Compen",
        "co2Others.n2oCompen",
        "co2Others.aaCompen",
        "co2Others.btpsCompensation",
      ].sort(),
    );
    expect(
      DEVICE_TARGETS(view)
        .filter((target) => target.select?.type === "notice.show")
        .map((target) => target.id),
    ).toEqual(["dateTime"]);
  });

  it("D3-OPT-015 D3-OPT-016 D3-OPT-017 D3-OPT-019 no recorder key, no paddles, no CPR soft key in Manual Defib and no voice recording entry exist", () => {
    expect(FRONT_CONTROLS.map((control) => control.labelKey)).not.toContain(
      "device.monitorD3.frontPanel.record",
    );
    expect(FRONT_CONTROLS).toHaveLength(20);
    const rig = running("manual");
    // Manual Defib mode has `Enter Sync` on soft2 and no `CPR` label (D3-MAN-009, D3-MAN-056).
    expect(softKeySlotsOf(rig.snapshot()).map((slot) => slot.labelKey)).toEqual([
      undefined,
      "device.monitorD3.softkey.enterSync",
      undefined,
    ]);
    // The alarm text `Pads/Paddles Off` of 12 (D3-MSG-019, 04 D3-ECG-063) is the one text that names paddles: the paddles themselves are not simulated (MD-9).
    const texts = screenTexts("en", ["padsPaddlesOff"]);
    for (const absent of ["Paddles", "Record key", "microphone", "Voice Record"]) {
      expect(texts.includes(absent), absent).toBe(false);
    }
  });

  it("D3-OPT-018 D3-OPT-020 D3-OPT-021 the text Remote Sync, the network messages and the auto test texts never appear in any language", () => {
    for (const locale of ["en", "cs", "uk"] as const) {
      const texts = screenTexts(locale);
      for (const absent of [
        "Remote Sync",
        "CMS",
        "IP Address",
        "Auto Test",
        "Test Due",
        "Test Failed",
      ]) {
        expect(texts.includes(absent), `${locale} ${absent}`).toBe(false);
      }
    }
  });

  it("D3-OPT-023 the custom events G and H are not offered", () => {
    const rig = running("monitor");
    tap(rig, "event");
    const view = rig.snapshot().context.panel;
    expect(view?.menu).toBe("markEvent");
    const items = DEVICE_MENUS.get("markEvent")?.items.map((item) => item.id);
    expect(items).toHaveLength(6);
  });

  it("D3-OPT-022 the mode knob never shows the notice: every turn between the modes and to off", () => {
    const rig = running("monitor");
    for (const position of ["manual", "pacer", "aed", "monitor"] as const) {
      rig.send({ type: "modeKnob.turn", position });
      expect(noticeShown(rig.snapshot()), position).toBe(false);
    }
    expect(toneCount(rig)).toBe(0);
  });

  it("D3-OPT-034 pressing the Exit footer or a panel button never shows the notice", () => {
    const rig = running("monitor");
    openMainMenu(rig);
    pressPanelItem(rig, "exit");
    expect(noticeShown(rig.snapshot())).toBe(false);
  });
});
