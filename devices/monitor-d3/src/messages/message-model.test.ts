import { describe, expect, it } from "vitest";

import { alarmDriveOf } from "../machine/alarm-drive.js";
import { createRig, createRunningRig, withBattery } from "../machine/machine-rig.test-support.js";
import { MESSAGE_CATALOGUE } from "./message-catalogue.js";
import { NO_MESSAGES, NO_MESSAGE_INPUTS, selectMessages } from "./message-model.js";
import { isSelectable, message, requestsAlarm, timed } from "./message-spec.js";

import type { MessageInputs } from "./message-model.js";

const MARK = { text: "Generic 16:08:45", markedAt: 1000 } as const;

describe("MonitorD3 message model", () => {
  it("D3-MSG-001 has the seven places and every one is empty in a device without messages", () => {
    expect(Object.keys(NO_MESSAGES).sort()).toEqual([
      "dialog",
      "pacerStatus",
      "param",
      "physAlarmArea",
      "promptArea",
      "techAlarmArea",
      "therapyPrompt",
    ]);
    const rig = createRunningRig();
    expect(selectMessages(rig.snapshot(), NO_MESSAGE_INPUTS, rig.clock.now())).toEqual(NO_MESSAGES);
    rig.stop();
  });

  it("D3-MSG-002 the physiological alarm area takes its entry from the alarm system and is empty from the stub", () => {
    const rig = createRunningRig();
    expect(selectMessages(rig.snapshot()).physAlarmArea).toBeUndefined();
    const inputs: MessageInputs = { ...NO_MESSAGE_INPUTS, physAlarms: ["lowBattery"] };
    // lowBattery belongs to the technical area, so the physiological area does not show it
    expect(selectMessages(rig.snapshot(), inputs, 0).physAlarmArea).toBeUndefined();
    rig.stop();
  });

  it("D3-MSG-003 the technical alarm area shows one message at a time, the first entry the alarm system gives", () => {
    const rig = createRunningRig();
    const inputs: MessageInputs = { ...NO_MESSAGE_INPUTS, techAlarms: ["lowBattery", "noBattery"] };
    expect(selectMessages(rig.snapshot(), inputs, 0).techAlarmArea).toEqual({
      key: "lowBattery",
      textKey: "device.monitorD3.msg.lowBattery",
    });
    const owner: MessageInputs = { ...NO_MESSAGE_INPUTS, techAlarms: ["noBattery", "lowBattery"] };
    expect(selectMessages(rig.snapshot(), owner, 0).techAlarmArea?.key).toBe("noBattery");
    expect(
      selectMessages(rig.snapshot(), { ...NO_MESSAGE_INPUTS, techAlarms: ["notImplemented"] }, 0)
        .techAlarmArea,
    ).toBeUndefined();
    rig.stop();
  });

  it("D3-MSG-004 puts the notice, then a mark, then a prompt into the prompt area from the machine state and the clock", () => {
    const rig = createRunningRig();
    const inputs: MessageInputs = {
      ...NO_MESSAGE_INPUTS,
      mark: MARK,
      prompts: [{ key: "learningEcg", startedAt: 0 }],
    };
    const at = rig.clock.now();
    expect(selectMessages(rig.snapshot(), inputs, 1000).promptArea?.source).toBe("mark");
    expect(selectMessages(rig.snapshot(), inputs, 6000).promptArea?.source).toBe("prompt");
    rig.send({ type: "notice.show" });
    expect(selectMessages(rig.snapshot(), inputs, at).promptArea).toEqual({ source: "notice" });
    rig.stop();
  });

  it("D3-MSG-005 D3-MSG-006 the therapy prompt and the pacer status are empty in every mode without inputs", () => {
    for (const position of ["monitor", "manual", "aed", "pacer"] as const) {
      const rig = createRunningRig(position);
      const places = selectMessages(rig.snapshot(), NO_MESSAGE_INPUTS, rig.clock.now());
      expect(places.therapyPrompt, position).toEqual([]);
      expect(places.pacerStatus, position).toBeUndefined();
      expect(places.param, position).toEqual([]);
      rig.stop();
    }
  });

  it("D3-MSG-007 only the kinds phys and tech request an alarm tone, the lamp or an Alarm Pause effect", () => {
    expect(requestsAlarm("phys")).toBe(true);
    expect(requestsAlarm("tech")).toBe(true);
    for (const kind of ["status", "notice", "dialog"] as const) {
      expect(requestsAlarm(kind), kind).toBe(false);
    }
    for (const spec of MESSAGE_CATALOGUE) {
      expect(requestsAlarm(spec.kind), spec.key).toBe(spec.kind === "tech" || spec.kind === "phys");
    }
  });

  it("D3-MSG-007 a notice and a dialog change nothing of the alarm drive points: no lamp, no pause backlight, no tone", () => {
    const rig = createRig({ setup: withBattery(1) });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    const before = alarmDriveOf(rig.snapshot());
    rig.send({ type: "notice.show" });
    const places = selectMessages(rig.snapshot(), NO_MESSAGE_INPUTS, rig.clock.now());
    expect(places.promptArea?.source).toBe("notice");
    expect(places.dialog?.key).toBe("batteryDepleted");
    // The depleted battery is a special alarm (high, audible); the notice and the dialog change nothing of it.
    expect(before).toMatchObject({ audible: "high", special: true, pauseBacklight: false });
    expect(alarmDriveOf(rig.snapshot())).toEqual(before);
    rig.stop();
  });

  it("D3-MSG-008 has the lifetimes while, timed, until and per 05 in the model, and the notice is timed 3 s", () => {
    const lifetimes = MESSAGE_CATALOGUE.map((spec) => spec.lifetime.type);
    expect(lifetimes).toEqual([
      "timed",
      "alarm",
      "alarm",
      "until",
      "alarm",
      "alarm",
      "alarm",
      "alarm",
      "alarm",
      "alarm",
      "while",
      "while",
      "while",
      "alarm",
      "alarm",
      "alarm",
      "alarm",
      "alarm",
      "alarm",
      "alarm",
      ...Array.from({ length: 22 }, () => "while"),
      ...Array.from({ length: 33 }, () => "alarm"),
    ]);
    expect(MESSAGE_CATALOGUE[0].lifetime).toEqual(timed(3000));
    expect(
      message(
        "x",
        "device.monitorD3.msg.notImplemented",
        "param",
        "status",
        { type: "while" },
        "v1",
        "04",
      ).lifetime,
    ).toEqual({ type: "while" });
  });

  it("D3-MSG-012 is a pure function of the machine state and the clock: the same input gives the same places and nothing is changed", () => {
    const rig = createRunningRig();
    rig.send({ type: "notice.show" });
    const inputs: MessageInputs = { ...NO_MESSAGE_INPUTS, mark: MARK };
    const snapshot = rig.snapshot();
    const log = [...rig.log];
    const first = selectMessages(snapshot, inputs, 2000);
    const second = selectMessages(snapshot, inputs, 2000);
    expect(second).toEqual(first);
    expect(rig.snapshot()).toBe(snapshot);
    expect(rig.log).toEqual(log);
    expect(selectMessages(snapshot, inputs, 7000).promptArea).toEqual({ source: "notice" });
    rig.stop();
  });

  it("D3-MSG-014 selects a v1 row always and an owner row only when its owner triggers it", () => {
    const v1 = message(
      "a",
      "device.monitorD3.msg.lowBattery",
      "param",
      "status",
      { type: "while" },
      "v1",
      "04",
    );
    const owner = { ...v1, use: "owner" } as const;
    expect(isSelectable(v1, false)).toBe(true);
    expect(isSelectable(owner, false)).toBe(false);
    expect(isSelectable(owner, true)).toBe(true);
  });

  it("D3-MSG-015 no message is sent to the server or written to the run record: showing every message adds no action", () => {
    const rig = createRig({ setup: withBattery(1) });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    const actions = [...rig.actions];
    rig.send({ type: "notice.show" });
    selectMessages(rig.snapshot(), NO_MESSAGE_INPUTS, rig.clock.now());
    expect(rig.actions).toEqual(actions);
    expect(rig.actions.map((action) => action.type)).toEqual(["powerChanged"]);
    rig.stop();
  });

  it("D3-MSG-016 a switch-on starts without messages and during the splash no place has a text", () => {
    const rig = createRig({ setup: withBattery(1) });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(1000);
    expect(selectMessages(rig.snapshot(), { ...NO_MESSAGE_INPUTS, mark: MARK }, 1000)).toEqual(
      NO_MESSAGES,
    );
    rig.stop();
  });

  it("D3-MSG-016 the end of the switch-off delay and a loss of power remove every message at once", () => {
    const rig = createRig({ setup: withBattery(1) });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    rig.send({ type: "notice.show" });
    const inputs: MessageInputs = {
      ...NO_MESSAGE_INPUTS,
      mark: { text: "x", markedAt: rig.clock.now() },
    };
    expect(selectMessages(rig.snapshot(), inputs, rig.clock.now()).dialog?.key).toBe(
      "batteryDepleted",
    );
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(selectMessages(rig.snapshot(), inputs, rig.clock.now())).toEqual(NO_MESSAGES);
    rig.advance(10_000);
    expect(selectMessages(rig.snapshot(), inputs, rig.clock.now())).toEqual(NO_MESSAGES);
    rig.stop();
  });

  it("D3-PWR-045 D3-MSG-001 the dialog place holds the depleted battery dialog while the condition holds and not after mains returns", () => {
    const rig = createRig({ setup: withBattery(2) });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    rig.advance(4000);
    expect(selectMessages(rig.snapshot(), NO_MESSAGE_INPUTS, 0).dialog).toEqual({
      key: "batteryDepleted",
      textKey: "device.monitorD3.msg.batteryDepleted",
    });
    rig.send({ type: "server.setMains", on: true, source: "instructor" });
    expect(selectMessages(rig.snapshot(), NO_MESSAGE_INPUTS, 0).dialog).toBeUndefined();
    rig.stop();
  });

  it("D3-MSG-017 leaving a mode leaves no therapy prompt and no pacer status behind: every mode starts with its own texts", () => {
    const rig = createRunningRig("manual");
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(selectMessages(rig.snapshot(), NO_MESSAGE_INPUTS, 0).therapyPrompt).toEqual([]);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    const places = selectMessages(rig.snapshot(), NO_MESSAGE_INPUTS, 0);
    expect(places.therapyPrompt).toEqual([]);
    expect(places.pacerStatus).toBeUndefined();
    rig.stop();
  });
});
