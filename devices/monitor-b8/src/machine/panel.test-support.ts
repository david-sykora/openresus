import { afterEach } from "vitest";

import { createRig, withStartMode } from "./machine-rig.test-support.js";

import type { MenuLookup } from "../menus/menu-definition.js";
import type { MachineRig } from "./machine-rig.test-support.js";
import type { AnyEventObject } from "xstate";

/** A point of the screen in logical px. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** The middle of every key of the main menu bar, y 958..1019 (B8-SCR-049 to B8-SCR-061). */
export const KEYS = {
  home: { x: 55, y: 988 },
  alarmsSetup: { x: 158, y: 988 },
  monitorSetup: { x: 268, y: 988 },
  procedures: { x: 379, y: 988 },
  dataPages: { x: 483, y: 988 },
  trends: { x: 590, y: 988 },
  printWaveforms: { x: 699, y: 988 },
  freezeSnapshot: { x: 805, y: 988 },
  nibpStart: { x: 914, y: 988 },
  nibpAuto: { x: 1020, y: 988 },
  zeroAll: { x: 1125, y: 988 },
  audioPause: { x: 1227, y: 988 },
} as const;

/** The middle of the places of the main screen (02). */
export const PLACES = {
  patientBox: { x: 1046, y: 55 },
  timeBox: { x: 1206, y: 55 },
  iconSlot: { x: 80, y: 55 },
  messageBox: { x: 240, y: 56 },
  hr: { x: 1119, y: 214 },
  spo2: { x: 1119, y: 426 },
  co2: { x: 1119, y: 639 },
  temp: { x: 801, y: 851 },
  nibp: { x: 1119, y: 851 },
  /** Inside the waveform area while a panel is open, x 642..958 (B8-SCR-052). */
  waveform: { x: 800, y: 300 },
} as const;

/** The middle of the exit key, x 467..624, y 885..945 (B8-SCR-076). */
export const EXIT: Point = { x: 545, y: 915 };

/** The row tops of the controls with one row of tabs (B8-SCR-071). */
const ROW_TOPS = [222, 300, 377, 455, 532, 610, 687, 765];

/**
 * The middle of a control of a page with one row of tabs: 158 x 58 px at the column `x` and the row.
 *
 * @param x - The column.
 * @param row - The row, 0 to 7.
 * @returns The point.
 */
export function controlAt(x: number, row: number): Point {
  return { x: x + 79, y: (ROW_TOPS.at(row) ?? 0) + 29 };
}

/**
 * The middle of a tab of the first row: 158 px wide from x 6, y 147..201 (B8-SCR-069).
 *
 * @param index - The tab, from 0.
 * @returns The point.
 */
export function tabAt(index: number): Point {
  return { x: 6 + 158 * index + 79, y: 174 };
}

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/**
 * A device on the normal screen with the instant start, on a fake clock at time 0.
 *
 * @param menus - The menus of the device; the real ones when omitted.
 * @returns The rig, stopped after the test.
 */
export function startOn(menus?: MenuLookup): MachineRig {
  const rig = createRig({
    setup: withStartMode("instant"),
    ...(menus === undefined ? {} : { menus }),
  });
  rigs.push(rig);
  rig.send({ type: "press.power" });
  rig.take();
  return rig;
}

/** A touch: the press and the release at a point. */
export function touch(rig: MachineRig, point: Point): void {
  rig.send({ type: "touch.press", x: point.x, y: point.y });
  rig.send({ type: "touch.release", x: point.x, y: point.y });
}

/** The keys of the messages that show. */
export function messageKeys(rig: MachineRig): readonly string[] {
  return rig.snapshot().context.messages.entries.map((entry) => entry.key);
}

/** The events the machine processed with a type. */
export function eventsOf(rig: MachineRig, type: string): readonly AnyEventObject[] {
  return rig.events.filter((event) => event.type === type);
}

/** The focus id of the machine. */
export function focusOf(rig: MachineRig): string | undefined {
  return rig.snapshot().context.focus;
}
