import { afterEach, describe, expect, it } from "vitest";

import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { FOUR_TARGETS, centreOf, fixedTargets } from "../input/input.test-support.js";
import { entryOf } from "../lookup.js";
import { createRig, playedTones, withMains, withStartMode } from "./machine-rig.test-support.js";

import type { MonitorB8Event, PowerState } from "./index.js";
import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The setup of the matrix tests: the instant start, a loud touch tone and mains as the state needs it. */
function matrixSetup(startMode: "realistic" | "instant"): MonitorB8SetupProfile {
  const base = withStartMode(startMode);
  return { ...base, sounds: { ...base.sounds, touchVolume: 10 } };
}

/** The presses and instructor events that bring a rig from `standby` into a power state. */
const BRING_INTO: Readonly<Record<PowerState, readonly MonitorB8Event[]>> = {
  noPower: [],
  standby: [],
  starting: [{ type: "press.power" }],
  on: [{ type: "press.power" }],
  poweringDown: [{ type: "press.power" }, { type: "press.power" }],
  powerFail: [
    { type: "press.power" },
    { type: "server.setMains", on: false, source: "instructor" },
  ],
};

/** A rig brought into a power state, with the four test targets, effects taken. */
function inState(state: PowerState): MachineRig {
  const rig = createRig({
    setup:
      state === "noPower"
        ? withMains(false, matrixSetup("instant"))
        : matrixSetup(state === "starting" ? "realistic" : "instant"),
    targets: fixedTargets(FOUR_TARGETS),
  });
  rigs.push(rig);
  for (const event of entryOf(BRING_INTO, state)) {
    rig.send(event);
  }
  rig.take();
  return rig;
}

const STATES: readonly PowerState[] = [
  "noPower",
  "standby",
  "starting",
  "on",
  "poweringDown",
  "powerFail",
];

/** The state each state goes to at a press of the on/standby button (B8-CTL-041). */
const AFTER_POWER_PRESS: Readonly<Record<PowerState, PowerState>> = {
  noPower: "noPower",
  standby: "on",
  starting: "starting",
  on: "poweringDown",
  poweringDown: "standby",
  powerFail: "powerFail",
};

/** Whether touch and the knob act: only in on and poweringDown (B8-CTL-027, B8-CTL-039, PW05, PW09, PW16). */
const INPUT_STATES: readonly PowerState[] = ["on", "poweringDown"];

const TARGET_A = FOUR_TARGETS[0];
const CENTRE_A = TARGET_A === undefined ? { x: 0, y: 0 } : centreOf(TARGET_A);

describe("MonitorB8 control matrix of 01-controls", () => {
  it.each(STATES)(
    "B8-CTL-041 B8-CTL-040 the on/standby button in %s does what the matrix says, at the press",
    (state) => {
      const rig = inState(state);
      rig.send({ type: "press.power" });
      expect(rig.power()).toBe(entryOf(AFTER_POWER_PRESS, state));
    },
  );

  it.each(STATES)(
    "B8-CTL-020 B8-CTL-021 B8-CTL-027 B8-CTL-060 touch on a focusable element in %s: focus at the press and the function at the release in on and poweringDown, nothing elsewhere",
    (state) => {
      const rig = inState(state);
      rig.send({ type: "touch.press", ...CENTRE_A });
      const acts = INPUT_STATES.includes(state);
      expect(rig.snapshot().context.focus).toBe(acts ? "a" : undefined);
      expect(playedTones(rig.effects)).toEqual(acts ? ["tone-touch 1"] : []);
      rig.send({ type: "touch.release", ...CENTRE_A });
      expect(rig.snapshot().context.messages.entries.length).toBe(acts ? 1 : 0);
      if (!acts) {
        expect(rig.effects).toEqual([]);
      }
    },
  );

  it.each(STATES)(
    "B8-CTL-033 B8-CTL-039 B8-CTL-060 the knob turned in %s moves the focus only in on and poweringDown",
    (state) => {
      const rig = inState(state);
      rig.send({ type: "knob.rotate", delta: 1 });
      expect(rig.snapshot().context.focus).toBe(INPUT_STATES.includes(state) ? "a" : undefined);
      if (!INPUT_STATES.includes(state)) {
        expect(rig.effects).toEqual([]);
      }
    },
  );

  it.each(STATES)(
    "B8-CTL-034 B8-CTL-039 B8-CTL-060 the knob pressed in %s acts on the focused element in on and poweringDown, silences the alarm in powerFail, nothing elsewhere",
    (state) => {
      const rig = inState(state);
      rig.send({ type: "knob.rotate", delta: 1 });
      rig.take();
      rig.send({ type: "knob.press" });
      const acts = INPUT_STATES.includes(state);
      expect(rig.snapshot().context.messages.entries.length).toBe(acts ? 1 : 0);
      if (state === "powerFail") {
        expect(rig.snapshot().matches({ powerFail: "silent" })).toBe(true);
      } else if (!acts) {
        expect(rig.effects).toEqual([]);
      }
    },
  );

  it("B8-CTL-061 the events are separate: a touch press alone runs no function, a release alone runs no function", () => {
    const rig = inState("on");
    rig.send({ type: "touch.press", ...CENTRE_A });
    expect(rig.snapshot().context.messages.entries).toEqual([]);
    rig.send({ type: "touch.release", ...CENTRE_A });
    expect(rig.snapshot().context.messages.entries).toHaveLength(1);
  });

  it("B8-PWR-004 B8-CTL-027 B8-CTL-039 a device without mains never acts on any input", () => {
    const rig = createRig({ setup: withMains(false), targets: fixedTargets(FOUR_TARGETS) });
    rigs.push(rig);
    for (const event of [
      { type: "press.power" },
      { type: "touch.press", ...CENTRE_A },
      { type: "touch.release", ...CENTRE_A },
      { type: "knob.rotate", delta: 1 },
      { type: "knob.press" },
    ] as const) {
      rig.send(event);
    }
    expect(rig.power()).toBe("noPower");
    expect(rig.effects).toEqual([]);
  });
});
