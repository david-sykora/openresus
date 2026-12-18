import { describe, expect, it } from "vitest";

import { messageKeys, send, snapshotOf } from "./harness.test-support.js";
import {
  cprActions,
  highlightedRow,
  inMetronome,
  metronomeLogs,
  runningMetronome,
  selectRow,
  settingOf,
} from "./metronome-rig.test-support.js";
import { manualMachine, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function menuOpen(harness: Harness): boolean {
  return snapshotOf(harness).context.menu !== undefined;
}

function turn(harness: Harness, delta: -1 | 1, times: number): void {
  for (let step = 0; step < times; step += 1) {
    send(harness, { type: "dial.rotate", delta });
  }
}

function ratioParams(harness: Harness): unknown {
  return snapshotOf(harness).context.messages.active.find((message) => message.key === "cprRatio")
    ?.params;
}

describe("the CPR Metronome menu", () => {
  it("L15-CPR-011 the dial moves through the entries in list order and stops at the ends", () => {
    const harness = manualMachine();
    tap(harness, "cpr");
    const seen: (string | undefined)[] = [highlightedRow(harness)];
    for (let step = 0; step < 6; step += 1) {
      turn(harness, 1, 1);
      seen.push(highlightedRow(harness));
    }
    expect(seen).toEqual([
      "adultNoAirway",
      "adultAirway",
      "stop",
      "youthNoAirway",
      "youthAirway",
      "youthAirway",
      "youthAirway",
    ]);
    turn(harness, -1, 10);
    expect(highlightedRow(harness)).toBe("adultNoAirway");
  });

  it("UI16 ME05 L15-CPR-009 selecting an age-airway entry changes the ratio and closes the menu", () => {
    const harness = manualMachine();
    tap(harness, "cpr");
    turn(harness, 1, 3);
    send(harness, { type: "dial.press" });
    expect(menuOpen(harness)).toBe(false);
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(settingOf(harness)).toBe("youthNoAirway");
    expect(ratioParams(harness)).toEqual({ setting: "youthNoAirway", ratio: "15:2" });
    expect(
      cprActions(harness).map((action) => (action.type === "cprMetronome" ? action.ratio : "")),
    ).toEqual(["30:2", "15:2"]);
    expect(metronomeLogs(harness)).toEqual(["Metronome on", "Age-airway changed"]);
  });

  it("ME05 L15-CPR-013 keeps one cprRatio message when the setting changes", () => {
    const harness = runningMetronome();
    selectRow(harness, 1);
    expect(messageKeys(harness).filter((key) => key === "cprRatio")).toHaveLength(1);
    expect(ratioParams(harness)).toEqual({ setting: "adultAirway", ratio: "10:1" });
  });

  it("ME05 L15-CPR-004 selecting the active setting changes nothing", () => {
    const harness = runningMetronome();
    selectRow(harness, 0);
    expect(menuOpen(harness)).toBe(false);
    expect(cprActions(harness)).toHaveLength(1);
    expect(metronomeLogs(harness)).toEqual(["Metronome on"]);
  });

  it("UI17 ME06 L15-CPR-004 Stop Metronome stops the metronome and closes the menu", () => {
    const harness = runningMetronome();
    selectRow(harness, 2);
    expect(menuOpen(harness)).toBe(false);
    expect(inMetronome(harness, "off")).toBe(true);
    expect(messageKeys(harness)).not.toContain("cprRatio");
    expect(
      cprActions(harness).map((action) => (action.type === "cprMetronome" ? action.on : undefined)),
    ).toEqual([true, false]);
    expect(metronomeLogs(harness)).toEqual(["Metronome on", "Metronome off"]);
  });

  it("L15-CPR-011 the menu closes after the menu timeout and keeps the running setting", () => {
    const harness = manualMachine();
    tap(harness, "cpr");
    turn(harness, 1, 1);
    harness.clock.advanceBy(snapshotOf(harness).context.setup.general.menuTimeoutS * 1000);
    expect(menuOpen(harness)).toBe(false);
    expect(settingOf(harness)).toBe("adultNoAirway");
    expect(inMetronome(harness, "compressions")).toBe(true);
  });

  it("L15-CPR-011 the tocks go on while the menu is open", () => {
    const harness = manualMachine();
    tap(harness, "cpr");
    harness.clock.advanceBy(1200);
    expect(harness.tones.filter((tone) => tone === "tone-metronome-tock")).toHaveLength(3);
  });

  it("L15-CPR-009 a second metronome.stop logs nothing", () => {
    const harness = runningMetronome();
    send(harness, { type: "metronome.stop" });
    send(harness, { type: "metronome.stop" });
    expect(metronomeLogs(harness)).toEqual(["Metronome on", "Metronome off"]);
  });
});
