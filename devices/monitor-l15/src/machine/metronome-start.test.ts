import { describe, expect, it } from "vitest";

import { monitoredMachine } from "../monitoring/rig.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { aedTrainingProfile } from "../setup-profiles.js";
import { TOCK_MS } from "./constants.js";
import { messageKeys, send, snapshotOf } from "./harness.test-support.js";
import {
  closeMenu,
  cprActions,
  equalRatiosProfile,
  highlightedRow,
  inMetronome,
  metronomeLogs,
  ratiosProfile,
  runningMetronome,
  selectRow,
  settingOf,
} from "./metronome-rig.test-support.js";
import { monitorL15Machine } from "./monitor-l15-machine.js";
import { manualMachine, tap } from "./therapy-rig.test-support.js";

import type { MenuId } from "../menus/index.js";
import type { Harness } from "./harness.test-support.js";

function menuOf(harness: Harness): MenuId | undefined {
  return snapshotOf(harness).context.menu?.id;
}

function cprMessage(harness: Harness): readonly Record<string, unknown>[] {
  return snapshotOf(harness)
    .context.messages.active.filter((message) => message.key === "cprRatio")
    .map((message) => ({ ...message.params }));
}

describe("starting the metronome", () => {
  it("ME01 L15-CPR-004 CPR starts the metronome with Adult - No Airway and opens the menu", () => {
    const harness = manualMachine();
    tap(harness, "cpr");
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(settingOf(harness)).toBe("adultNoAirway");
    expect(menuOf(harness)).toBe("cpr");
    expect(highlightedRow(harness)).toBe("adultNoAirway");
    expect(cprActions(harness)).toEqual([
      { type: "cprMetronome", on: true, ratio: "30:2", at: expect.any(Number) as number },
    ]);
    expect(metronomeLogs(harness)).toEqual(["Metronome on"]);
  });

  it("ME01 L15-CPR-013 the message and the first tock come with the key press", () => {
    const harness = manualMachine();
    tap(harness, "cpr");
    expect(messageKeys(harness)).toContain("cprRatio");
    expect(cprMessage(harness)).toEqual([{ setting: "adultNoAirway", ratio: "30:2" }]);
    expect(harness.tones.filter((tone) => tone === "tone-metronome-tock")).toHaveLength(1);
  });

  it("ME02 L15-CPR-005 CPR starts the metronome without a menu when the four ratios are equal", () => {
    const harness = manualMachine({}, { setup: equalRatiosProfile("15:2") });
    tap(harness, "cpr");
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(menuOf(harness)).toBeUndefined();
    expect(cprActions(harness)).toEqual([
      { type: "cprMetronome", on: true, ratio: "15:2", at: expect.any(Number) as number },
    ]);
  });

  it("ME03 L15-CPR-011 CPR reopens the menu with the active setting highlighted", () => {
    const harness = runningMetronome();
    send(harness, { type: "press.cpr" });
    send(harness, { type: "release.cpr" });
    expect(menuOf(harness)).toBe("cpr");
    expect(highlightedRow(harness)).toBe("adultNoAirway");
    expect(cprActions(harness)).toHaveLength(1);
    expect(metronomeLogs(harness)).toEqual(["Metronome on"]);
  });

  it("ME03 L15-CPR-011 the highlight starts on a changed setting", () => {
    const harness = runningMetronome();
    selectRow(harness, 4);
    expect(settingOf(harness)).toBe("youthAirway");
    tap(harness, "cpr");
    expect(menuOf(harness)).toBe("cpr");
    expect(highlightedRow(harness)).toBe("youthAirway");
  });

  it("ME04 L15-CPR-005 CPR stops the running metronome when the four ratios are equal", () => {
    const harness = manualMachine({}, { setup: equalRatiosProfile("30:2") });
    tap(harness, "cpr");
    tap(harness, "cpr");
    expect(inMetronome(harness, "off")).toBe(true);
    expect(messageKeys(harness)).not.toContain("cprRatio");
    expect(metronomeLogs(harness)).toEqual(["Metronome on", "Metronome off"]);
  });

  it("ME15 L15-CPR-004 CPR does nothing while the setup Metronome is off", () => {
    const harness = manualMachine(
      {},
      {
        setup: { ...factoryProfile, metronome: { ...factoryProfile.metronome, metronome: false } },
      },
    );
    tap(harness, "cpr");
    expect(inMetronome(harness, "off")).toBe(true);
    expect(menuOf(harness)).toBeUndefined();
    expect(harness.tones).not.toContain("tone-metronome-tock");
  });

  it("ME13 L15-CPR-006 CPR does nothing outside the Manual mode", () => {
    const harness = monitoredMachine({}, { setup: aedTrainingProfile });
    tap(harness, "cpr");
    expect(snapshotOf(harness).context.mode).not.toBe("manual");
    expect(inMetronome(harness, "off")).toBe(true);
    expect(menuOf(harness)).toBeUndefined();
    expect(harness.tones).not.toContain("tone-metronome-tock");
  });

  it("ME14 L15-PAC-033 CPR is refused while pacing is on", () => {
    const harness = manualMachine(
      {},
      { machine: monitorL15Machine.provide({ guards: { pacerOn: () => true } }) },
    );
    tap(harness, "cpr");
    expect(inMetronome(harness, "off")).toBe(true);
    expect(cprActions(harness)).toEqual([]);
  });

  it("L15-CPR-010 starting the metronome leaves the patient flags to the instructor", () => {
    const harness = manualMachine();
    const before = snapshotOf(harness).context.patient;
    tap(harness, "cpr");
    harness.clock.advanceBy(10 * TOCK_MS);
    expect(snapshotOf(harness).context.patient).toEqual(before);
    expect(cprActions(harness)).toHaveLength(1);
  });

  it("L15-CPR-004 HOME SCREEN closes the menu and keeps the setting running", () => {
    const harness = manualMachine();
    tap(harness, "cpr");
    closeMenu(harness);
    expect(menuOf(harness)).toBeUndefined();
    expect(inMetronome(harness, "compressions")).toBe(true);
    expect(settingOf(harness)).toBe("adultNoAirway");
  });

  it("L15-CPR-002 the ratio comes from the setup profile", () => {
    const harness = manualMachine({}, { setup: ratiosProfile({ adultNoAirwayRatio: "20:2" }) });
    tap(harness, "cpr");
    expect(cprMessage(harness)).toEqual([{ setting: "adultNoAirway", ratio: "20:2" }]);
  });
});
