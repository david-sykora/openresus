import { afterEach, describe, expect, it } from "vitest";

import { PASSWORD_KEYS } from "../dialogs/dialog-types.js";
import { softKeySlotsOf } from "./input-selectors.js";
import { createRig } from "./machine-rig.test-support.js";
import { modeOf, noticeShown, statusOf } from "./selectors.js";
import {
  cursorOf,
  panelOf,
  press,
  profileWith,
  runningOn,
  tap,
  tones,
  turn,
} from "./ui.test-support.js";

import type { DialogState, PasswordKey } from "../dialogs/dialog-types.js";
import type { MachineRig } from "./machine-rig.test-support.js";
import type { ProfilePatch } from "./ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running Monitor device on a profile with an access, the mode actions recorded in the log. */
function monitorWith(access: ProfilePatch): MachineRig {
  const rig = runningOn("monitor", access, { recordModes: true });
  rigs.push(rig);
  return rig;
}

/** The mode in the status the device reports (D3-PWR-094). */
function statusMode(rig: MachineRig): string | undefined {
  return statusOf(rig.snapshot()).mode;
}

/** The open dialog, or a failure. */
function dialogOf(rig: MachineRig): DialogState {
  const { dialog } = rig.snapshot().context;
  if (dialog === undefined) {
    throw new Error("No dialog is open");
  }
  return dialog;
}

/** Turns the knob until a key of the password dialog has the focus. */
function focusKey(rig: MachineRig, key: PasswordKey): void {
  let tries = 0;
  while (tries < PASSWORD_KEYS.length) {
    const { dialog } = rig.snapshot().context;
    if (dialog?.kind === "password" && PASSWORD_KEYS.at(dialog.focus) === key) {
      return;
    }
    turn(rig, 1);
    tries += 1;
  }
  throw new Error(`The key ${key} did not get the focus`);
}

/** Presses a key of the password dialog with the knob. */
function pressKey(rig: MachineRig, key: PasswordKey): void {
  focusKey(rig, key);
  press(rig);
}

/** The keys of the digits of a text: each character that is a key of the dialog. */
function digitKeys(text: string): readonly PasswordKey[] {
  return Array.from({ length: text.length }, (_unused, index) => text.charAt(index)).flatMap(
    (character) => PASSWORD_KEYS.filter((key) => key === character),
  );
}

/** Enters digits and then `OK`. */
function enterPassword(rig: MachineRig, digits: string): void {
  for (const key of digitKeys(digits)) {
    pressKey(rig, key);
  }
  pressKey(rig, "ok");
}

/** The digits in the field of the password dialog. */
function digitsOf(rig: MachineRig): string | undefined {
  const { dialog } = rig.snapshot().context;
  return dialog?.kind === "password" ? dialog.digits : undefined;
}

describe("MonitorD3 manual therapy access: direct and the modes that never ask", () => {
  it.each(["manual", "pacer"] as const)(
    "D3-PWR-070 D3-SET-030 access direct enters %s at once",
    (mode) => {
      const rig = monitorWith({ therapyAccess: "direct" });
      rig.send({ type: "modeKnob.turn", position: mode });
      expect(modeOf(rig.snapshot())).toBe(mode);
      expect(statusMode(rig)).toBe(mode);
      expect(rig.snapshot().context.dialog).toBeUndefined();
    },
  );

  it.each(["confirmed", "password"] as const)(
    "D3-PWR-070 D3-SET-030 access %s never asks for Monitor and AED mode",
    (therapyAccess) => {
      const rig = monitorWith({ therapyAccess });
      rig.send({ type: "modeKnob.turn", position: "aed" });
      expect(modeOf(rig.snapshot())).toBe("aed");
      rig.send({ type: "modeKnob.turn", position: "monitor" });
      expect(modeOf(rig.snapshot())).toBe("monitor");
      expect(rig.snapshot().context.dialog).toBeUndefined();
    },
  );
});

describe("MonitorD3 manual therapy access: confirmed", () => {
  it.each([
    ["manual", "device.monitorD3.msg.areYouSureEnterManualDefib"],
    ["pacer", "device.monitorD3.msg.areYouSureEnterPacer"],
  ] as const)(
    "D3-PWR-071 D3-SET-030 access confirmed: the turn to %s runs Monitor mode and shows Prompt with Confirm and Cancel, the focus on Confirm",
    (mode, message) => {
      const rig = monitorWith({ therapyAccess: "confirmed" });
      rig.send({ type: "modeKnob.turn", position: mode });
      expect(modeOf(rig.snapshot())).toBe("monitor");
      expect(statusMode(rig)).toBe("monitor");
      expect(rig.snapshot().context.knob).toBe(mode);
      expect(dialogOf(rig)).toMatchObject({
        kind: "answers",
        titleKey: "device.monitorD3.screen.prompt",
        messageKey: message,
        focus: 0,
      });
      const [first, second, third] = softKeySlotsOf(rig.snapshot());
      expect(first.labelKey).toBeUndefined();
      expect(second).toMatchObject({
        labelKey: "device.monitorD3.softkey.confirm",
        selected: true,
      });
      expect(third).toMatchObject({ labelKey: "device.monitorD3.softkey.cancel", selected: false });
    },
  );

  it("D3-PWR-072 Confirm on soft2 enters the mode with its entry effects, in the order of a mode change", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.log.length = 0;
    tap(rig, "soft2");
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(statusMode(rig)).toBe("manual");
    expect(rig.snapshot().context.dialog).toBeUndefined();
    expect(rig.log.filter((line) => line.includes("monitor") || line.includes("manual"))).toEqual([
      "exit monitor",
      "enter manual",
    ]);
    expect(cursorOf(rig)).toBe("ecg1Lead");
  });

  it("D3-SCR-081 D3-PWR-072 a knob press on the focused Confirm acts like soft2", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    press(rig);
    expect(modeOf(rig.snapshot())).toBe("pacer");
  });

  it("D3-SCR-081 MN24 a detent moves the focus to the next answer in slot order and wraps; the focused answer is drawn selected", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    turn(rig, 1);
    expect(dialogOf(rig)).toMatchObject({ focus: 1 });
    expect(softKeySlotsOf(rig.snapshot())[2]).toMatchObject({ selected: true });
    expect(softKeySlotsOf(rig.snapshot())[1]).toMatchObject({ selected: false });
    turn(rig, 1);
    expect(dialogOf(rig)).toMatchObject({ focus: 0 });
    turn(rig, -1);
    expect(dialogOf(rig)).toMatchObject({ focus: 1 });
  });

  it("D3-PWR-072 Cancel on soft3 and on the knob closes the dialog; Monitor mode stays while the knob stays", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    tap(rig, "soft3");
    expect(rig.snapshot().context.dialog).toBeUndefined();
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(rig.snapshot().context.knob).toBe("manual");
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    turn(rig, 1);
    press(rig);
    expect(rig.snapshot().context.dialog).toBeUndefined();
    expect(modeOf(rig.snapshot())).toBe("monitor");
  });

  it("D3-PWR-072 D3-PWR-075 a turn of the knob away closes the dialog without access, and a turn back asks again", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.log.length = 0;
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    expect(rig.snapshot().context.dialog).toBeUndefined();
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(rig.log.filter((line) => line.startsWith("enter") || line.startsWith("exit"))).toEqual(
      [],
    );
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(rig.snapshot().context.dialog).toBeDefined();
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(rig.snapshot().context.dialog).toBeUndefined();
    expect(modeOf(rig.snapshot())).toBe("aed");
  });

  it("D3-PWR-075 the access is asked at every entry: no unlock for the mission", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    tap(rig, "soft2");
    expect(modeOf(rig.snapshot())).toBe("manual");
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(rig.snapshot().context.dialog).toBeDefined();
    expect(modeOf(rig.snapshot())).toBe("monitor");
    rig.advance(600_000);
    expect(rig.snapshot().context.dialog).toBeDefined();
  });

  it("D3-PWR-072 AED mode ends at the turn to Manual Defib: its exit runs, then Monitor mode with the dialog (D3-AED-008)", () => {
    const rig = runningOn("aed", { therapyAccess: "confirmed" }, { recordModes: true });
    rigs.push(rig);
    rig.log.length = 0;
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(rig.log.filter((line) => line.startsWith("enter") || line.startsWith("exit"))).toEqual([
      "exit aed",
      "enter monitor",
    ]);
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(rig.snapshot().context.dialog).toBeDefined();
  });

  it("D3-PWR-075 D3-CTL-036 menu and event close the dialog as Cancel, open no panel and mark nothing", () => {
    for (const key of ["menu", "event"] as const) {
      const rig = monitorWith({ therapyAccess: "confirmed" });
      rig.send({ type: "modeKnob.turn", position: "manual" });
      tap(rig, key);
      expect(rig.snapshot().context.dialog, key).toBeUndefined();
      expect(panelOf(rig), key).toBeUndefined();
      expect(
        rig.actions.filter((action) => action.type === "eventMarked"),
        key,
      ).toEqual([]);
      expect(modeOf(rig.snapshot()), key).toBe("monitor");
    }
  });

  it("D3-PWR-075 while the dialog shows the therapy keys are inactive; lead, gain, nibp and alarmPause act as in Monitor mode", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    const before = rig.events.length;
    for (const key of ["energyDown", "energyUp", "charge", "shock"] as const) {
      tap(rig, key);
    }
    expect(rig.events.slice(before).some((event) => event.type.startsWith("key."))).toBe(false);
    for (const key of ["lead", "gain", "nibp", "alarmPause"] as const) {
      tap(rig, key);
      expect(
        rig.events.some((event) => event.type === `key.${key}`),
        key,
      ).toBe(true);
    }
    expect(rig.snapshot().context.dialog).toBeDefined();
  });

  it("D3-PWR-075 a soft key whose slot is blank (soft1) does nothing under the dialog and shows no notice", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    const plays = tones(rig).length;
    tap(rig, "soft1");
    expect(noticeShown(rig.snapshot())).toBe(false);
    expect(tones(rig)).toHaveLength(plays);
  });
});

describe("MonitorD3 manual therapy access: password", () => {
  it("D3-PWR-073 D3-SET-030 access password: Monitor mode runs and Enter Password shows with an empty field, the focus on 0, soft keys blank", () => {
    const rig = monitorWith({ therapyAccess: "password" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(dialogOf(rig)).toEqual({ kind: "password", target: "manual", digits: "", focus: 0 });
    expect(softKeySlotsOf(rig.snapshot()).map((slot) => slot.labelKey)).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("D3-PWR-073 the knob moves the focus over 0..9, DEL, OK and Cancel and wraps; a press enters the digit", () => {
    const rig = monitorWith({ therapyAccess: "password" });
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    turn(rig, -1);
    expect(PASSWORD_KEYS.at(dialogOf(rig).focus)).toBe("cancel");
    turn(rig, 1);
    expect(PASSWORD_KEYS.at(dialogOf(rig).focus)).toBe("0");
    turn(rig, 3);
    press(rig);
    expect(digitsOf(rig)).toBe("3");
  });

  it("D3-PWR-073 the field takes at most four digits: a fifth is ignored and plays no tone; DEL empties it", () => {
    const rig = monitorWith({ therapyAccess: "password" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    for (const key of digitKeys("1234")) {
      pressKey(rig, key);
    }
    expect(digitsOf(rig)).toBe("1234");
    const plays = tones(rig).length;
    focusKey(rig, "5");
    const afterTurn = tones(rig).length;
    press(rig);
    expect(digitsOf(rig)).toBe("1234");
    expect(tones(rig)).toHaveLength(afterTurn);
    expect(afterTurn).toBeGreaterThan(plays);
    pressKey(rig, "del");
    expect(digitsOf(rig)).toBe("");
  });

  it("D3-PWR-074 D3-SET-031 OK with the four digits equal to the password enters the mode as Confirm does (0000 and 0420)", () => {
    for (const [therapyPassword, digits] of [
      ["0000", "0000"],
      ["0420", "0420"],
    ] as const) {
      const rig = monitorWith({ therapyAccess: "password", therapyPassword });
      rig.send({ type: "modeKnob.turn", position: "manual" });
      enterPassword(rig, digits);
      expect(modeOf(rig.snapshot()), digits).toBe("manual");
      expect(rig.snapshot().context.dialog, digits).toBeUndefined();
    }
  });

  it.each([
    ["a wrong password", "1111"],
    ["a partial password", "000"],
    ["no digits", ""],
    ["the password with a leading zero lost", "420"],
  ])("D3-PWR-074 %s empties the field, the dialog stays, no message", (_name, digits) => {
    const rig = monitorWith({ therapyAccess: "password", therapyPassword: "0420" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    enterPassword(rig, digits);
    expect(digitsOf(rig)).toBe("");
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-PWR-074 a wrong entry can be followed by the right one", () => {
    const rig = monitorWith({ therapyAccess: "password", therapyPassword: "0420" });
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    enterPassword(rig, "9999");
    enterPassword(rig, "0420");
    expect(modeOf(rig.snapshot())).toBe("pacer");
  });

  it("D3-PWR-074 Cancel closes the dialog as in D3-PWR-072; menu and event close it too", () => {
    const rig = monitorWith({ therapyAccess: "password" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    pressKey(rig, "cancel");
    expect(rig.snapshot().context.dialog).toBeUndefined();
    expect(modeOf(rig.snapshot())).toBe("monitor");
    for (const [key, position] of [
      ["menu", "pacer"],
      ["event", "manual"],
    ] as const) {
      rig.send({ type: "modeKnob.turn", position });
      expect(rig.snapshot().context.dialog, key).toBeDefined();
      tap(rig, key);
      expect(rig.snapshot().context.dialog, key).toBeUndefined();
      expect(panelOf(rig), key).toBeUndefined();
    }
  });

  it("D3-PWR-075 the password is the one of the profile in force: a pending profile does not change it until the next switch-on", () => {
    const rig = monitorWith({ therapyAccess: "password", therapyPassword: "0420" });
    rig.send({
      type: "setup.changed",
      profileId: rig.snapshot().context.profileId,
      profile: profileWith({ therapyAccess: "password", therapyPassword: "7777" }),
    });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    enterPassword(rig, "7777");
    expect(modeOf(rig.snapshot())).toBe("monitor");
    enterPassword(rig, "0420");
    expect(modeOf(rig.snapshot())).toBe("manual");
  });
});

describe("MonitorD3 manual therapy access: every path into the mode", () => {
  it("D3-PWR-070 PW03 a switch-on with the knob at Manual Defib asks first; the main screen is Monitor mode with the dialog", () => {
    const rig = runningOn("manual", { therapyAccess: "confirmed" }, { recordModes: true });
    rigs.push(rig);
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(statusMode(rig)).toBe("monitor");
    expect(rig.snapshot().context.dialog).toBeDefined();
    expect(cursorOf(rig)).toBe("category");
    tap(rig, "soft2");
    expect(modeOf(rig.snapshot())).toBe("manual");
  });

  it("D3-PWR-070 PW06 a turn during the start-up to Pacer asks first at the end of it", () => {
    const rig = runningOn("monitor", { therapyAccess: "password" });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(20_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(1000);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    rig.advance(5000);
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(dialogOf(rig)).toMatchObject({ kind: "password", target: "pacer" });
  });

  it("D3-PWR-070 PW10 D3-PWR-022 a cancelled switch-off into Manual Defib asks first; into direct access enters at once", () => {
    const asks = runningOn("manual", { therapyAccess: "direct" });
    rigs.push(asks);
    asks.send({ type: "modeKnob.turn", position: "off" });
    asks.advance(3000);
    asks.send({ type: "modeKnob.turn", position: "manual" });
    expect(modeOf(asks.snapshot())).toBe("manual");
    const confirm = runningOn("monitor", { therapyAccess: "confirmed" });
    rigs.push(confirm);
    confirm.send({ type: "modeKnob.turn", position: "off" });
    confirm.advance(3000);
    confirm.send({ type: "modeKnob.turn", position: "manual" });
    expect(modeOf(confirm.snapshot())).toBe("monitor");
    expect(confirm.snapshot().context.dialog).toBeDefined();
    expect(confirm.snapshot().context.knob).toBe("manual");
    tap(confirm, "soft2");
    expect(modeOf(confirm.snapshot())).toBe("manual");
  });

  it("D3-PWR-070 PW15 a restart after a loss of power with the knob at Pacer asks first", () => {
    const rig = runningOn("pacer", { therapyAccess: "confirmed" });
    rigs.push(rig);
    tap(rig, "soft2");
    expect(modeOf(rig.snapshot())).toBe("pacer");
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    rig.advance(10_000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    rig.advance(5000);
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(rig.snapshot().context.dialog).toBeDefined();
  });

  it("D3-PWR-021 the switch-off delay closes the dialog; a cancelled switch-off into the same position asks again", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(rig.snapshot().context.dialog).toBeDefined();
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.snapshot().context.dialog).toBeUndefined();
    rig.advance(2000);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(rig.snapshot().context.dialog).toBeDefined();
    expect(modeOf(rig.snapshot())).toBe("monitor");
  });

  it("D3-PWR-072 a panel that is open when the knob asks is replaced by the dialog and not restored (D3-SCR-075)", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    tap(rig, "menu");
    expect(panelOf(rig)).toBe("main");
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(panelOf(rig)).toBeUndefined();
    tap(rig, "soft3");
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-PWR-072 the grant restarts the rows of the new mode like a mode change (D3-SCR-118)", () => {
    const rig = monitorWith({ therapyAccess: "confirmed", monitorPara: "spo2" });
    rig.advance(7000);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(1000);
    const origins = rig.snapshot().context.rowOrigins;
    const wave1 = origins.wave1;
    tap(rig, "soft2");
    expect(rig.snapshot().context.rowOrigins.wave1).toBe(wave1);
    expect(rig.snapshot().context.rowOrigins.auxWave).toBe(rig.clock.now());
  });
});

/** The origins of the rows by id, as `id@ms`, sorted. */
function originsOf(rig: MachineRig): readonly string[] {
  return Object.entries(rig.snapshot().context.rowOrigins)
    .map(([id, origin]) => `${id}@${String(origin)}`)
    .sort();
}

describe("MonitorD3 manual therapy access: the rows of the mode actually entered (D3-SCR-118, D3-SCR-020)", () => {
  it.each(["confirmed", "password"] as const)(
    "D3-SCR-118 D3-PWR-070 access %s: a turn from AED to Manual Defib enters Monitor mode, so wave1 keeps its origin, wave2 and wave3 start at the turn and the auxiliary row is dropped",
    (therapyAccess) => {
      const rig = runningOn("aed", { therapyAccess, monitorPara: "spo2" });
      rigs.push(rig);
      const start = rig.snapshot().context.missionStartedAt;
      expect(originsOf(rig)).toEqual([`auxWave@${String(start)}`, `wave1@${String(start)}`]);
      rig.advance(3000);
      const turnAt = rig.clock.now();
      rig.send({ type: "modeKnob.turn", position: "manual" });
      expect(modeOf(rig.snapshot())).toBe("monitor");
      expect(originsOf(rig)).toEqual([
        `wave1@${String(start)}`,
        `wave2@${String(turnAt)}`,
        `wave3@${String(turnAt)}`,
      ]);
    },
  );

  it("D3-SCR-118 D3-PWR-070 a turn from Pacer to Manual Defib with confirmed access: Monitor rows, wave1 and wave2 keep their origin, wave3 starts", () => {
    const rig = runningOn("pacer", { therapyAccess: "confirmed" });
    rigs.push(rig);
    const start = rig.snapshot().context.missionStartedAt;
    tap(rig, "soft2");
    expect(modeOf(rig.snapshot())).toBe("pacer");
    rig.advance(2000);
    const turnAt = rig.clock.now();
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(originsOf(rig)).toEqual([
      `wave1@${String(start)}`,
      `wave2@${String(start)}`,
      `wave3@${String(turnAt)}`,
    ]);
  });

  it("D3-SCR-118 D3-PWR-070 a turn from a granted Manual Defib to Pacer with password access enters Monitor mode: wave1 keeps its origin, wave2 and wave3 start at the turn, the auxiliary row is dropped", () => {
    const rig = runningOn("monitor", { therapyAccess: "password", monitorPara: "spo2" });
    rigs.push(rig);
    const start = rig.snapshot().context.missionStartedAt;
    rig.send({ type: "modeKnob.turn", position: "manual" });
    enterPassword(rig, "0000");
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(Object.keys(rig.snapshot().context.rowOrigins).sort()).toEqual(["auxWave", "wave1"]);
    rig.advance(2000);
    const turnAt = rig.clock.now();
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(originsOf(rig)).toEqual([
      `wave1@${String(start)}`,
      `wave2@${String(turnAt)}`,
      `wave3@${String(turnAt)}`,
    ]);
  });

  it("D3-SCR-118 D3-PWR-070 a turn from Monitor mode asks without restarting any row", () => {
    const rig = monitorWith({ therapyAccess: "confirmed" });
    const before = originsOf(rig);
    rig.advance(2000);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(originsOf(rig)).toEqual(before);
    expect(before).toHaveLength(3);
  });

  it.each(["confirmed", "password"] as const)(
    "D3-SCR-118 PW10 D3-PWR-070 access %s: a cancelled switch-off into Manual Defib runs Monitor mode, the rows it showed keep their origin",
    (therapyAccess) => {
      const rig = monitorWith({ therapyAccess });
      const before = originsOf(rig);
      rig.send({ type: "modeKnob.turn", position: "off" });
      rig.advance(3000);
      rig.send({ type: "modeKnob.turn", position: "manual" });
      expect(modeOf(rig.snapshot())).toBe("monitor");
      expect(originsOf(rig)).toEqual(before);
    },
  );

  it("D3-SCR-118 PW10 a cancelled switch-off from AED into Pacer with confirmed access: Monitor rows, wave1 kept, wave2 and wave3 new", () => {
    const rig = runningOn("aed", { therapyAccess: "confirmed" });
    rigs.push(rig);
    const start = rig.snapshot().context.missionStartedAt;
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(3000);
    const turnAt = rig.clock.now();
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(originsOf(rig)).toEqual([
      `wave1@${String(start)}`,
      `wave2@${String(turnAt)}`,
      `wave3@${String(turnAt)}`,
    ]);
  });

  it.each(["confirmed", "password"] as const)(
    "D3-SCR-118 PW01 D3-PWR-070 a switch-on with the knob at Manual Defib and access %s starts the rows of Monitor mode at the turn",
    (therapyAccess) => {
      const rig = runningOn("manual", { therapyAccess });
      rigs.push(rig);
      const start = rig.snapshot().context.missionStartedAt;
      expect(modeOf(rig.snapshot())).toBe("monitor");
      expect(originsOf(rig)).toEqual([
        `wave1@${String(start)}`,
        `wave2@${String(start)}`,
        `wave3@${String(start)}`,
      ]);
    },
  );

  it("D3-SCR-118 PW06 D3-PWR-070 a turn during the start-up to Pacer with password access: the rows of Monitor mode, all from the turn of the start", () => {
    const rig = createRig({ setup: profileWith({ therapyAccess: "password" }) });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(500);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    const start = rig.snapshot().context.missionStartedAt;
    rig.advance(4000);
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(originsOf(rig)).toEqual([
      `wave1@${String(start)}`,
      `wave2@${String(start)}`,
      `wave3@${String(start)}`,
    ]);
  });

  it("D3-SCR-118 PW15 D3-PWR-070 a restart after a loss of power with the knob at Pacer and access confirmed starts the rows of Monitor mode", () => {
    const rig = runningOn("pacer", { therapyAccess: "confirmed" });
    rigs.push(rig);
    tap(rig, "soft2");
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    rig.advance(10_000);
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    const start = rig.clock.now();
    rig.advance(5000);
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(originsOf(rig)).toEqual([
      `wave1@${String(start)}`,
      `wave2@${String(start)}`,
      `wave3@${String(start)}`,
    ]);
  });

  it("D3-SCR-118 D3-PWR-072 the aed-training example: AED, knob to Manual Defib asks the password; the rows of Monitor mode are right, and the right password then enters Manual Defib with the rows of Manual Defib", () => {
    const rig = runningOn("aed", {
      therapyAccess: "password",
      therapyPassword: "0000",
      monitorPara: "spo2",
    });
    rigs.push(rig);
    const start = rig.snapshot().context.missionStartedAt;
    rig.advance(2000);
    const turnAt = rig.clock.now();
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(originsOf(rig)).toEqual([
      `wave1@${String(start)}`,
      `wave2@${String(turnAt)}`,
      `wave3@${String(turnAt)}`,
    ]);
    rig.advance(1000);
    const grantAt = rig.clock.now();
    enterPassword(rig, "0000");
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(originsOf(rig).filter((entry) => entry.startsWith("wave1"))).toEqual([
      `wave1@${String(start)}`,
    ]);
    expect(Object.keys(rig.snapshot().context.rowOrigins).sort()).toEqual(["auxWave", "wave1"]);
    expect(rig.snapshot().context.rowOrigins.auxWave).toBeGreaterThanOrEqual(grantAt);
  });
});
