import { describe, expect, it } from "vitest";

import { KEY_IDS, MODE_POSITIONS } from "./machine/index.js";
import { createRig, withMains } from "./machine/machine-rig.test-support.js";

import type { MonitorD3Event } from "./machine/index.js";

/** One event of every key kind the machine accepts: every key twice (down and up) and the navigation knob. */
const KEY_EVENTS: readonly MonitorD3Event[] = [
  ...KEY_IDS.flatMap((key): readonly MonitorD3Event[] => [
    { type: `press.${key}` },
    { type: `release.${key}` },
  ]),
  { type: "navKnob.press" },
];

describe("MonitorD3 machine", () => {
  it("D3-PWR-002 starts in the state off with the knob at off", () => {
    const rig = createRig();
    expect(rig.snapshot().matches("off")).toBe(true);
    expect(rig.snapshot().context.knob).toBe("off");
    rig.stop();
  });

  it("D3-CTL-021 D3-CTL-024 ignores every key, soft key and navigation knob event in off and changes nothing", () => {
    const rig = createRig({ setup: withMains(true) });
    const before = rig.snapshot();
    for (const event of KEY_EVENTS) {
      rig.send(event);
    }
    expect(rig.snapshot()).toBe(before);
    expect(rig.log).toEqual([]);
    rig.stop();
  });

  it("D3-CTL-020 names 13 keys and soft keys with separate press and release events and five mode positions in clockwise order", () => {
    expect(KEY_IDS).toHaveLength(13);
    expect(KEY_EVENTS.filter((event) => event.type.startsWith("press."))).toHaveLength(13);
    expect(KEY_EVENTS.filter((event) => event.type.startsWith("release."))).toHaveLength(13);
    expect(MODE_POSITIONS).toEqual(["manual", "monitor", "off", "pacer", "aed"]);
  });

  it("D3-CTL-024 PW06 keys and the navigation knob change nothing in starting, noPower and shuttingDown either", () => {
    const rig = createRig({ setup: withMains(true) });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    rig.send({ type: "modeKnob.turn", position: "off" });
    const countdown = rig.snapshot();
    for (const event of KEY_EVENTS) {
      rig.send(event);
    }
    expect(rig.snapshot()).toBe(countdown);
    rig.advance(10_000);
    const closing = rig.snapshot();
    for (const event of KEY_EVENTS) {
      rig.send(event);
    }
    expect(rig.snapshot()).toBe(closing);
    rig.stop();
  });
});
