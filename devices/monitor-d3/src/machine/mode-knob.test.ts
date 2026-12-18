import { afterEach, describe, expect, it } from "vitest";

import { MODE_POSITIONS } from "./events.js";
import { createRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { KNOB_ANGLES, neighbourOf } from "./mode-knob.js";
import { modeOf, powerStateOf } from "./selectors.js";

import type { ModePosition } from "./events.js";
import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

/** One step that brings a device into a state: a turn of the knob or a wait in ms. */
type Step = readonly ["turn", ModePosition] | readonly ["wait", number];

/**
 * The power states of the control matrix of 01, each with the steps that reach it from a new
 * device (mains on) and whether the device has no power; the insertion order is the order of the matrix.
 */
const STATES = new Map<string, readonly Step[]>([
  ["off", []],
  ["noPower", [["turn", "monitor"]]],
  ["starting", [["turn", "monitor"]]],
  [
    "on monitor",
    [
      ["turn", "monitor"],
      ["wait", 4000],
    ],
  ],
  [
    "on manual",
    [
      ["turn", "manual"],
      ["wait", 4000],
    ],
  ],
  [
    "on pacer",
    [
      ["turn", "pacer"],
      ["wait", 4000],
    ],
  ],
  [
    "on aed",
    [
      ["turn", "aed"],
      ["wait", 4000],
    ],
  ],
  [
    "countdown",
    [
      ["turn", "monitor"],
      ["wait", 4000],
      ["turn", "off"],
      ["wait", 3000],
    ],
  ],
  [
    "closing",
    [
      ["turn", "monitor"],
      ["wait", 4000],
      ["turn", "off"],
      ["wait", 10_500],
    ],
  ],
]);

/** The state of a device that is `on` in a mode. */
const ON_STATES = new Map<ModePosition, string>([
  ["monitor", "on monitor"],
  ["manual", "on manual"],
  ["pacer", "on pacer"],
  ["aed", "on aed"],
]);

/** A device in the named state, its log cleared. */
function inState(state: string): MachineRig {
  const rig = createRig({
    setup: state === "noPower" ? withBattery(0, withMains(false)) : withMains(true),
    recordModes: true,
  });
  rigs.push(rig);
  for (const [kind, value] of STATES.get(state) ?? []) {
    if (kind === "turn") {
      rig.send({ type: "modeKnob.turn", position: value });
    } else {
      rig.advance(value);
    }
  }
  rig.log.length = 0;
  return rig;
}

/** What a device shows of its power and mode after a turn: `power:mode:knob`. */
function outcome(rig: MachineRig): string {
  const snapshot = rig.snapshot();
  return `${powerStateOf(snapshot)}:${modeOf(snapshot) ?? "-"}:${snapshot.context.knob}`;
}

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/**
 * The mode-knob rows of the control matrix of 01 and of 03, one row per state and one column per
 * target position `manual`, `monitor`, `off`, `pacer`, `aed` (the order of the knob). Every cell is
 * written out by hand: it is the power, the mode and the knob after the turn.
 */
const MATRIX = new Map<string, readonly string[]>(
  Object.entries({
    off: [
      "starting:manual:manual",
      "starting:monitor:monitor",
      "off:-:off",
      "starting:pacer:pacer",
      "starting:aed:aed",
    ],
    noPower: [
      "noPower:-:manual",
      "noPower:-:monitor",
      "off:-:off",
      "noPower:-:pacer",
      "noPower:-:aed",
    ],
    starting: [
      "starting:manual:manual",
      "starting:monitor:monitor",
      "off:-:off",
      "starting:pacer:pacer",
      "starting:aed:aed",
    ],
    "on monitor": [
      "on:manual:manual",
      "on:monitor:monitor",
      "shuttingDown:-:off",
      "on:pacer:pacer",
      "on:aed:aed",
    ],
    "on manual": [
      "on:manual:manual",
      "on:monitor:monitor",
      "shuttingDown:-:off",
      "on:pacer:pacer",
      "on:aed:aed",
    ],
    "on pacer": [
      "on:manual:manual",
      "on:monitor:monitor",
      "shuttingDown:-:off",
      "on:pacer:pacer",
      "on:aed:aed",
    ],
    "on aed": [
      "on:manual:manual",
      "on:monitor:monitor",
      "shuttingDown:-:off",
      "on:pacer:pacer",
      "on:aed:aed",
    ],
    countdown: [
      "on:manual:manual",
      "on:monitor:monitor",
      "shuttingDown:-:off",
      "on:pacer:pacer",
      "on:aed:aed",
    ],
    closing: [
      "shuttingDown:-:manual",
      "shuttingDown:-:monitor",
      "shuttingDown:-:off",
      "shuttingDown:-:pacer",
      "shuttingDown:-:aed",
    ],
  }),
);

describe("MonitorD3 mode knob: the control matrix", () => {
  for (const [state, cells] of MATRIX) {
    it(`D3-CTL-063 D3-CTL-064 D3-CTL-065 KN01 KN10 the mode knob rows of the control matrix: a turn to every position in the state ${state}`, () => {
      MODE_POSITIONS.forEach((position, column) => {
        const rig = inState(state);
        rig.send({ type: "modeKnob.turn", position });
        expect(outcome(rig), `${state} to ${position}`).toBe(cells.at(column));
      });
    });
  }
});

describe("MonitorD3 mode knob: the gestures", () => {
  it("D3-CTL-060 a turn to a label jumps straight to that position: the positions in between are passed without effect, also off", () => {
    const rig = inState("on monitor");
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(outcome(rig)).toBe("on:pacer:pacer");
    expect(rig.log).toEqual(["exit monitor", "enter pacer"]);
    expect(rig.powerChanges().filter((change) => !change.on)).toEqual([]);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(outcome(rig)).toBe("on:manual:manual");
  });

  it("D3-CTL-063 monitor to pacer never starts the switch-off delay: no countdown state is passed", () => {
    const rig = inState("on monitor");
    const states: string[] = [];
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    states.push(powerStateOf(rig.snapshot()));
    rig.advance(20_000);
    states.push(powerStateOf(rig.snapshot()));
    expect(states).toEqual(["on", "on"]);
    expect(rig.sound.calls).toEqual(["play tone-startup"]);
  });

  it.each([
    ["manual", -1, "manual"],
    ["manual", 1, "monitor"],
    ["monitor", -1, "manual"],
    ["monitor", 1, "off"],
    ["off", -1, "monitor"],
    ["off", 1, "pacer"],
    ["pacer", -1, "off"],
    ["pacer", 1, "aed"],
    ["aed", -1, "pacer"],
    ["aed", 1, "aed"],
  ] as const)(
    "D3-CTL-061 D3-CTL-063 a rotate of one detent from %s with delta %i leaves the knob at %s: one detent to the neighbour, nothing beyond manual or aed",
    (from, delta, expected) => {
      expect(neighbourOf(from, delta) ?? from).toBe(expected);
    },
  );

  it("D3-CTL-063 D3-CTL-061 a rotate beyond manual or beyond aed does nothing: the same snapshot, nothing requested", () => {
    for (const [state, delta] of [
      ["on manual", -1],
      ["on aed", 1],
    ] as const) {
      const rig = inState(state);
      const before = rig.snapshot();
      rig.send({ type: "modeKnob.rotate", delta });
      expect(rig.snapshot()).toBe(before);
      expect(rig.log).toEqual([]);
    }
  });

  it("D3-CTL-063 D3-CTL-061 a rotate moves one detent and that position takes effect: monitor clockwise is off and starts the switch-off delay", () => {
    const rig = inState("on monitor");
    rig.send({ type: "modeKnob.rotate", delta: 1 });
    expect(outcome(rig)).toBe("shuttingDown:-:off");
    rig.send({ type: "modeKnob.rotate", delta: 1 });
    expect(outcome(rig)).toBe("on:pacer:pacer");
    rig.send({ type: "modeKnob.rotate", delta: -1 });
    rig.send({ type: "modeKnob.rotate", delta: -1 });
    expect(outcome(rig)).toBe("on:monitor:monitor");
  });

  it("D3-CTL-064 a turn to the position the knob already has does nothing in every power state", () => {
    for (const state of STATES.keys()) {
      const rig = inState(state);
      const before = rig.snapshot();
      rig.send({ type: "modeKnob.turn", position: rig.snapshot().context.knob });
      expect(rig.snapshot(), state).toBe(before);
      expect(rig.log, state).toEqual([]);
    }
  });

  it("D3-CTL-065 the knob acts in every power state, also without power: the position changes at once and is kept", () => {
    const rig = inState("noPower");
    for (const position of ["aed", "pacer", "manual"] as const) {
      rig.send({ type: "modeKnob.turn", position });
      expect(rig.snapshot().context.knob).toBe(position);
      expect(rig.power()).toBe("noPower");
    }
    rig.advance(60_000);
    expect(rig.snapshot().context.knob).toBe("manual");
  });

  it("D3-CTL-066 KN10 a mode change while on runs the exit list of the old mode and then the entry list of the new mode, and sends no action and plays no sound", () => {
    const pairs = [
      ["monitor", "manual"],
      ["manual", "pacer"],
      ["pacer", "aed"],
      ["aed", "monitor"],
    ] as const;
    for (const [from, to] of pairs) {
      const rig = inState(ON_STATES.get(from) ?? "on monitor");
      rig.send({ type: "modeKnob.turn", position: to });
      // The AED protocol queues its first voice prompt at the entry and clearing the queue is part of the exit (D3-SND-026, D3-AED-023).
      const lines = rig.log.filter((line) => !line.startsWith("speak ") && line !== "clearVoices");
      expect(lines, `${from} to ${to}`).toEqual([`exit ${from}`, `enter ${to}`]);
    }
  });

  it("D3-CTL-066 the leaving of the mode at a turn to off runs the exit list of the old mode only", () => {
    const rig = inState("on pacer");
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.log).toEqual(["exit pacer"]);
  });

  it("D3-CTL-067 the angle of every position: manual 270, monitor 315, off 0, pacer 45, aed 90 degrees", () => {
    expect(KNOB_ANGLES).toEqual({ manual: 270, monitor: 315, off: 0, pacer: 45, aed: 90 });
    expect(Object.entries(KNOB_ANGLES)).toEqual(
      MODE_POSITIONS.map((position, index) => [position, [270, 315, 0, 45, 90].at(index)]),
    );
  });
});
