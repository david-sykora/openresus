import { afterEach, describe, expect, it } from "vitest";

import {
  ALL_NOTICE_SOFT_KEYS,
  FOUR_TARGETS,
  fixedSoftKeys,
  fixedTargets,
} from "../input/input.test-support.js";
import { KEY_MATRIX, MATRIX_COLUMNS, MATRIX_INPUTS, activityOf } from "../input/key-matrix.js";
import { createRig, createRunningRig, withMains } from "./machine-rig.test-support.js";
import { noticeShown } from "./selectors.js";

import type { InputActivity, MatrixColumn, MatrixInput } from "../input/key-matrix.js";
import type { MachineRig, RigOptions } from "./machine-rig.test-support.js";

const SPEC = import.meta.glob<string>("../../../../docs/devices/monitor-d3/01-controls.md", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The row labels of the control matrix of 01 and the inputs they stand for. */
const ROW_INPUTS: readonly (readonly [string, readonly MatrixInput[]])[] = [
  ["`navKnob` rotate", ["navKnob.rotate"]],
  ["`navKnob` press", ["navKnob.press"]],
  ["`lead`", ["lead"]],
  ["`gain`", ["gain"]],
  ["`nibp`", ["nibp"]],
  ["`alarmPause`", ["alarmPause"]],
  ["`event`", ["event"]],
  ["`menu`", ["menu"]],
  ["`soft1` to `soft3`", ["soft1", "soft2", "soft3"]],
  ["`energyDown`, `energyUp`", ["energyDown", "energyUp"]],
  ["`charge`", ["charge"]],
  ["`shock`", ["shock"]],
];

/** The activity the control matrix of 01 gives each input in each column: "no effect" and "inactive" are inactive, every other cell acts. */
function specMatrix(): ReadonlyMap<string, InputActivity> {
  const text = Object.values(SPEC).join("");
  const start = text.indexOf("\n## Control matrix\n");
  const end = text.indexOf("\n## Transitions (controls)\n");
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  const cells = new Map<string, InputActivity>();
  for (const line of text.slice(start, end).split("\n")) {
    const parts = line.split("|").map((cell) => cell.trim());
    const row = ROW_INPUTS.find(([label]) => label === parts[1]);
    if (row !== undefined) {
      for (const input of row[1]) {
        MATRIX_COLUMNS.forEach((column, index) => {
          const cell = parts[index + 2] ?? "";
          cells.set(
            `${input} ${column}`,
            cell.startsWith("no effect") || cell.startsWith("inactive") ? "inactive" : "active",
          );
        });
      }
    }
  }
  return cells;
}

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** The options that inject targets and soft-key labels. */
const INJECTED: RigOptions = {
  targets: fixedTargets(FOUR_TARGETS),
  softKeys: fixedSoftKeys(ALL_NOTICE_SOFT_KEYS),
};

/** A device in a column of the matrix: `off` and `noPower` are both the column `off`. */
function deviceIn(column: MatrixColumn, power: "off" | "noPower" | undefined): MachineRig {
  let rig: MachineRig;
  switch (column) {
    case "off":
      rig = createRig({ ...INJECTED });
      if (power === "noPower") {
        rig.send({ type: "server.setMains", on: false, source: "instructor" });
        rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
        rig.send({ type: "modeKnob.turn", position: "monitor" });
      }
      break;
    case "starting":
      rig = createRig({ ...INJECTED, setup: withMains(true) });
      rig.send({ type: "modeKnob.turn", position: "monitor" });
      rig.advance(1000);
      break;
    case "shuttingDown":
      rig = createRunningRig("monitor", INJECTED);
      rig.send({ type: "modeKnob.turn", position: "off" });
      rig.advance(1000);
      break;
    case "monitor":
    case "manual":
    case "aed":
    case "pacer":
      rig = createRunningRig(column, INJECTED);
      break;
  }
  rigs.push(rig);
  return rig;
}

/** The state of each case: the six columns and the two ways to be in `off`. */
const CASES: readonly (readonly [string, MatrixColumn, "off" | "noPower" | undefined])[] = [
  ["off", "off", "off"],
  ["noPower", "off", "noPower"],
  ["starting", "starting", undefined],
  ["Monitor", "monitor", undefined],
  ["Manual Defib", "manual", undefined],
  ["AED", "aed", undefined],
  ["Pacer", "pacer", undefined],
  ["shuttingDown", "shuttingDown", undefined],
];

/** The key tones requested so far. */
function toneCount(rig: MachineRig): number {
  return rig.sound.plays.filter((play) => play.id === "tone-key").length;
}

describe("MonitorD3 control matrix of 01", () => {
  it("D3-CTL-023 D3-CTL-024 KN09 the control matrix is the table of 01: every input in every column, read from the specification", () => {
    const spec = specMatrix();
    expect(spec.size).toBe(MATRIX_INPUTS.length * MATRIX_COLUMNS.length);
    for (const input of MATRIX_INPUTS) {
      for (const column of MATRIX_COLUMNS) {
        expect(activityOf(input, column), `${input} ${column}`).toBe(
          spec.get(`${input} ${column}`),
        );
      }
    }
    expect(Object.keys(KEY_MATRIX).sort()).toEqual([...MATRIX_INPUTS].sort());
  });

  it("D3-CTL-024 every input is inactive in off, noPower, starting and shuttingDown", () => {
    for (const input of MATRIX_INPUTS) {
      for (const column of ["off", "starting", "shuttingDown"] as const) {
        expect(activityOf(input, column), `${input} ${column}`).toBe("inactive");
      }
    }
  });

  describe.each(CASES)("in %s", (_name, column, power) => {
    it.each([
      "lead",
      "gain",
      "nibp",
      "alarmPause",
      "event",
      "menu",
      "energyDown",
      "energyUp",
      "charge",
      "shock",
    ] as const)(
      "D3-CTL-030 D3-CTL-031 D3-CTL-032 D3-CTL-033 D3-CTL-034 D3-CTL-035 D3-CTL-040 D3-CTL-041 D3-CTL-042 the key %s is routed as the matrix says: its named event when active, nothing when inactive, a tone only for lead, gain, nibp, alarmPause, menu and event and the energy keys and Charge with an effect",
      (key) => {
        const rig = deviceIn(column, power);
        rig.send({ type: `press.${key}` });
        rig.send({ type: `release.${key}` });
        const raised = rig.events.some((event) => event.type === `key.${key}`);
        expect(raised, key).toBe(activityOf(key, column) === "active");
        const acts = activityOf(key, column) === "active";
        const toneKeys: readonly string[] = [
          "lead",
          "gain",
          "nibp",
          "alarmPause",
          "menu",
          "event",
          "energyDown",
          "energyUp",
          "charge",
        ];
        expect(toneCount(rig), key).toBe(toneKeys.includes(key) ? Number(acts) : 0);
        expect(noticeShown(rig.snapshot()), key).toBe(false);
      },
    );

    it.each(["soft1", "soft2", "soft3"] as const)(
      "D3-CTL-022 D3-CTL-023 D3-CTL-024 the soft key %s with a label runs it where the matrix says active, with one tone",
      (key) => {
        const rig = deviceIn(column, power);
        rig.send({ type: `press.${key}` });
        const acts = activityOf(key, column) === "active";
        expect(noticeShown(rig.snapshot())).toBe(acts);
        expect(toneCount(rig)).toBe(acts ? 1 : 0);
      },
    );

    it("D3-CTL-050 D3-CTL-053 D3-CTL-024 a detent of the navigation knob moves the focus where the matrix says active, with one tone", () => {
      const rig = deviceIn(column, power);
      rig.send({ type: "navKnob.rotateCw" });
      const acts = activityOf("navKnob.rotate", column) === "active";
      expect(rig.snapshot().context.focus).toBe(acts ? "a" : undefined);
      expect(toneCount(rig)).toBe(acts ? 1 : 0);
    });

    it("D3-CTL-051 D3-CTL-054 D3-CTL-024 a press of the navigation knob selects the focused target where the matrix says active, and does nothing elsewhere", () => {
      const rig = deviceIn(column, power);
      rig.send({ type: "navKnob.rotateCw" });
      const before = toneCount(rig);
      rig.send({ type: "navKnob.press" });
      const acts = activityOf("navKnob.press", column) === "active";
      expect(noticeShown(rig.snapshot())).toBe(acts);
      expect(toneCount(rig) - before).toBe(acts ? 1 : 0);
    });
  });

  it("D3-CTL-024 the cases cover the eight states of the matrix and a device can be put in each", () => {
    expect(CASES.map(([, column]) => column)).toEqual([
      "off",
      "off",
      "starting",
      "monitor",
      "manual",
      "aed",
      "pacer",
      "shuttingDown",
    ]);
    const states = CASES.map(([, column, power]) => deviceIn(column, power).power());
    expect(states).toEqual(["off", "noPower", "starting", "on", "on", "on", "on", "shuttingDown"]);
  });
});
