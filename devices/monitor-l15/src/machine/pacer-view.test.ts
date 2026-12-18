import { describe, expect, it } from "vitest";

import { selectMessages } from "../messages/index.js";
import { ASYSTOLE_RHYTHM } from "../screen/patient.test-support.js";
import { padsOff } from "./aed-rig.test-support.js";
import { send, snapshotOf } from "./harness.test-support.js";
import { inView, pacerMachine, pacingNow, pacingProfile } from "./pacer-rig.test-support.js";
import {
  pacerFieldsOf,
  pacerLineShows,
  pacingScreenOf,
  selectMessageState,
  selectPacingDialog,
} from "./pacer-view.js";
import { selectScreen } from "./screens.js";
import { inManual, tap } from "./therapy-rig.test-support.js";
import {
  acquisitionIs,
  completeTwelveLead,
  twelveLeadMessages,
  withTwelveLeadCable,
} from "./twelve-lead-rig.test-support.js";

import type { ControlId } from "./events.js";
import type { Harness } from "./harness.test-support.js";

const ASYSTOLE = { rhythm: ASYSTOLE_RHYTHM };

/** A pacer that is on in asystole with the dialog open on `Rate`. */
function dialogOpen(): Harness {
  return pacingNow(ASYSTOLE);
}

function menuOf(harness: Harness): string | undefined {
  return snapshotOf(harness).context.menu?.id;
}

describe("PC01 PC05 PC06 PC07 the dialog the screen draws", () => {
  it("PC01 L15-PAC-010 L15-PAC-026 PACER opens SC-050 on Rate with Demand, 60 PPM and 0 mA", () => {
    const harness = dialogOpen();
    const dialog = selectPacingDialog(snapshotOf(harness));
    expect(dialog).toEqual({
      screen: "SC-050",
      label: "rate",
      mode: "demand",
      rateBpm: 60,
      paused: false,
      currentMa: 0,
    });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-050");
    expect(pacerLineShows(snapshotOf(harness))).toBe(false);
  });

  it("PC05 L15-PAC-027 RATE steps the rate in the header field and the value in the same snapshot", () => {
    const harness = dialogOpen();
    tap(harness, "rateUp");
    expect(selectPacingDialog(snapshotOf(harness))).toMatchObject({ rateBpm: 70, label: "rate" });
    tap(harness, "rateUp");
    expect(selectPacingDialog(snapshotOf(harness))).toMatchObject({ rateBpm: 80 });
  });

  it("PC07 L15-PAC-027 OQ-152 the first CURRENT press only switches to SC-051, the next ones step by 10 mA", () => {
    const harness = dialogOpen();
    tap(harness, "currentUp");
    expect(selectPacingDialog(snapshotOf(harness))).toMatchObject({
      screen: "SC-051",
      label: "current",
      currentMa: 0,
    });
    tap(harness, "currentUp");
    tap(harness, "currentUp");
    expect(selectPacingDialog(snapshotOf(harness))).toMatchObject({ currentMa: 20 });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-051");
  });

  it("PC06 PC07 RATE switches the label back to Rate without stepping", () => {
    const harness = dialogOpen();
    tap(harness, "currentUp");
    tap(harness, "rateUp");
    expect(selectPacingDialog(snapshotOf(harness))).toMatchObject({
      screen: "SC-050",
      rateBpm: 60,
    });
  });

  it("PC08 L15-PAC-027 the speed dial steps the shown value by 5 and the header follows", () => {
    const harness = dialogOpen();
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(selectPacingDialog(snapshotOf(harness))).toMatchObject({ rateBpm: 65 });
    tap(harness, "currentUp");
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(selectPacingDialog(snapshotOf(harness))).toMatchObject({ currentMa: 5 });
  });

  it("PC12 PC13 L15-PAC-018 SC-052 while PAUSE is held, SC-050 or SC-051 again at the release", () => {
    const harness = dialogOpen();
    send(harness, { type: "press.pause" });
    expect(selectPacingDialog(snapshotOf(harness))).toMatchObject({
      screen: "SC-052",
      paused: true,
      rateBpm: 60,
    });
    send(harness, { type: "release.pause" });
    expect(selectPacingDialog(snapshotOf(harness))?.screen).toBe("SC-050");
    tap(harness, "currentUp");
    send(harness, { type: "press.pause" });
    expect(selectPacingDialog(snapshotOf(harness))).toMatchObject({
      screen: "SC-052",
      label: "current",
    });
  });

  it("PC14 L15-PAC-015 the mode field is Non-Demand while the ECG source is lost, the setting stays", () => {
    const harness = pacingNow({
      ...ASYSTOLE,
      attachments: { ecgLeads: { set: "none", off: [] } },
    });
    expect(pacerFieldsOf(snapshotOf(harness).context).mode).toBe("nonDemand");
    expect(snapshotOf(harness).context.pacer.modeSetting).toBe("demand");
    expect(selectPacingDialog(snapshotOf(harness))?.mode).toBe("nonDemand");
  });

  it("PC01 there is no dialog with the pacer off or with the dialog closed", () => {
    const harness = pacerMachine(ASYSTOLE);
    expect(selectPacingDialog(snapshotOf(harness))).toBeUndefined();
    expect(pacingScreenOf(snapshotOf(harness))).toBeUndefined();
    tap(harness, "pacer");
    tap(harness, "home");
    expect(selectPacingDialog(snapshotOf(harness))).toBeUndefined();
    expect(pacingScreenOf(snapshotOf(harness))).toBe("SC-053");
  });
});

describe("PC10 L15-PAC-027 OQ-150 the dialog closes", () => {
  it("PC10 the 30 s timeout: 29.999 s the dialog is open, 30 s it is closed to the pacer line", () => {
    const harness = dialogOpen();
    harness.clock.advanceBy(29_999);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-050");
    expect(pacerLineShows(snapshotOf(harness))).toBe(false);
    harness.clock.advanceBy(1);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-053");
    expect(pacerLineShows(snapshotOf(harness))).toBe(true);
  });

  it("PC10 an input restarts the 30 s: RATE at 20 s keeps the dialog open until 50 s", () => {
    const harness = dialogOpen();
    harness.clock.advanceBy(20_000);
    tap(harness, "rateUp");
    harness.clock.advanceBy(29_999);
    expect(inView(harness, "dialog")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inView(harness, "line")).toBe(true);
  });

  it.each<readonly [ControlId, string | undefined]>([
    ["options", "options"],
    ["lead", "lead"],
    ["size", "size"],
    ["home", undefined],
    ["event", "notImplemented"],
    ["eventSummary", "notImplemented"],
    ["transmit", "transmit"],
    ["twelveLead", undefined],
  ])(
    "PC10 L15-PAC-027 %s closes the dialog to the pacer line and the menu that follows is %s",
    (control, menu) => {
      const harness = dialogOpen();
      tap(harness, control);
      expect(inView(harness, "line")).toBe(true);
      expect(selectPacingDialog(snapshotOf(harness))).toBeUndefined();
      expect(pacerLineShows(snapshotOf(harness))).toBe(true);
      expect(menuOf(harness)).toBe(menu);
      // The pacer keeps pacing: it is on, and the menu (if any) is on top of the pacer line.
      expect(snapshotOf(harness).context.pacer.on).toBe(true);
    },
  );

  it("PC10 X16 OQ-150 L15-L12-003 12-LEAD closes the dialog and then starts the 12-lead: the age prompt opens over the pacer line after 1 s", () => {
    const harness = pacingNow({ ...ASYSTOLE, ...withTwelveLeadCable() });
    tap(harness, "twelveLead");
    expect(inView(harness, "line")).toBe(true);
    expect(menuOf(harness)).toBeUndefined();
    harness.clock.advanceBy(999);
    expect(menuOf(harness)).toBeUndefined();
    harness.clock.advanceBy(1);
    expect(menuOf(harness)).toBe("twelveLeadAge");
    expect(pacerLineShows(snapshotOf(harness))).toBe(true);
    expect(inView(harness, "line")).toBe(true);
    expect(snapshotOf(harness).context.pacer.on).toBe(true);
  });

  it("PC10 X16 OQ-150 L15-L12-002 AQ01 12-LEAD closes the dialog and the refusal shows on the pacer line", () => {
    const harness = pacingNow({
      ...ASYSTOLE,
      attachments: { ecgLeads: { set: "none", off: [] } },
    });
    tap(harness, "twelveLead");
    expect(inView(harness, "line")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["twelveLeadUnavailable"]);
    harness.clock.advanceBy(5000);
    expect(menuOf(harness)).toBeUndefined();
  });

  it("PC10 X16 OQ-150 L15-L12-003 AQ04 12-LEAD closes the dialog and, with age and sex stored, starts the acquisition at once", () => {
    const harness = pacingNow({ ...ASYSTOLE, ...withTwelveLeadCable() });
    tap(harness, "twelveLead");
    harness.clock.advanceBy(1000);
    send(harness, { type: "dial.press" });
    send(harness, { type: "dial.press" });
    completeTwelveLead(harness);
    tap(harness, "rateUp");
    expect(inView(harness, "dialog")).toBe(true);
    tap(harness, "twelveLead");
    expect(inView(harness, "line")).toBe(true);
    expect(acquisitionIs(harness, "acquiring")).toBe(true);
    expect(twelveLeadMessages(harness)).toEqual(["acquiringTwelveLead"]);
  });

  it("PC10 L15-PAC-027 a speed dial press closes the dialog and opens no menu", () => {
    const harness = dialogOpen();
    send(harness, { type: "dial.press" });
    expect(inView(harness, "line")).toBe(true);
    expect(menuOf(harness)).toBeUndefined();
    expect(selectScreen(snapshotOf(harness))).toBe("SC-053");
  });

  it("PC31 L15-PAC-027 L15-OPT-008 PRINT keeps the dialog open and opens no panel", () => {
    const harness = dialogOpen();
    tap(harness, "print");
    expect(inView(harness, "dialog")).toBe(true);
    expect(menuOf(harness)).toBeUndefined();
    expect(selectScreen(snapshotOf(harness))).toBe("SC-050");
  });

  it("PC09 L15-PAC-031 with the Size menu open the menu screen shows and the pacer line stays in the rows", () => {
    const harness = dialogOpen();
    tap(harness, "size");
    expect(menuOf(harness)).toBe("size");
    expect(selectScreen(snapshotOf(harness))).not.toBe("SC-050");
    expect(pacerLineShows(snapshotOf(harness))).toBe(true);
  });

  it("PC33 ENERGY SELECT closes the dialog to the pacer line and the energy dialog opens", () => {
    const harness = dialogOpen();
    tap(harness, "energyUp");
    expect(inView(harness, "line")).toBe(true);
    expect(inManual(harness, "energySelect")).toBe(true);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-040");
  });

  it.each<ControlId>(["rateUp", "currentUp"])(
    "PC11 %s closes the energy dialog and opens the pacing dialog",
    (control) => {
      const harness = dialogOpen();
      tap(harness, "energyUp");
      tap(harness, control);
      expect(inManual(harness, "idle")).toBe(true);
      expect(selectScreen(snapshotOf(harness))).toBe(control === "rateUp" ? "SC-050" : "SC-051");
    },
  );
});

describe("PC11 the pacer line reopens the dialog", () => {
  it("PC11 L15-CTL-021 L15-CTL-022 RATE or CURRENT with the line showing reopen the dialog on that parameter", () => {
    const harness = dialogOpen();
    tap(harness, "home");
    tap(harness, "currentUp");
    expect(selectScreen(snapshotOf(harness))).toBe("SC-051");
    tap(harness, "home");
    tap(harness, "rateDown");
    expect(selectScreen(snapshotOf(harness))).toBe("SC-050");
  });

  it("PC11 SC-053 PAUSE does not reopen the dialog", () => {
    const harness = dialogOpen();
    tap(harness, "home");
    send(harness, { type: "press.pause" });
    expect(inView(harness, "line")).toBe(true);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-053");
  });

  it("PC11 an open menu closes when RATE reopens the dialog", () => {
    const harness = dialogOpen();
    tap(harness, "size");
    tap(harness, "rateUp");
    expect(menuOf(harness)).toBeUndefined();
    expect(selectScreen(snapshotOf(harness))).toBe("SC-050");
  });

  it("PC11 SC-005 an outline wins over the pacer line", () => {
    const harness = dialogOpen();
    tap(harness, "home");
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(selectScreen(snapshotOf(harness))).toBe("SC-005");
    expect(pacerLineShows(snapshotOf(harness))).toBe(true);
  });
});

describe("L15-PAC-028 L15-PAC-034 the pacer line among the messages", () => {
  function lineOf(harness: Harness): ReturnType<typeof selectMessageState>["active"][number] {
    const line = selectMessageState(snapshotOf(harness)).active.find(
      (message) => message.key === "pacerLine",
    );
    if (line === undefined) {
      throw new Error("The pacer line is not among the messages.");
    }
    return line;
  }

  it("L15-PAC-028 OQ-345 the line is a message of the status class, the oldest of it, with mode, rate, PAUSE and current", () => {
    const harness = pacingNow(ASYSTOLE, { setup: pacingProfile({ currentMa: 20, ratePpm: 90 }) });
    tap(harness, "home");
    expect(lineOf(harness)).toEqual({
      key: "pacerLine",
      params: { mode: "demand", rate: 90, paused: 0, current: 20 },
      expiresAtMs: undefined,
      seq: 0,
    });
    send(harness, { type: "press.pause" });
    expect(lineOf(harness).params).toMatchObject({ paused: 1, rate: 90 });
  });

  it("L15-PAC-028 there is no line while the dialog shows, with the pacer off or after PACER", () => {
    const harness = dialogOpen();
    const keys = (): string[] =>
      selectMessageState(snapshotOf(harness)).active.map((message) => message.key);
    expect(keys()).not.toContain("pacerLine");
    tap(harness, "home");
    expect(keys()).toContain("pacerLine");
    tap(harness, "pacer");
    expect(keys()).not.toContain("pacerLine");
  });

  it("L15-PAC-034 OQ-159 the line stays in the rows behind the Connect electrodes panel, with Pacing Stopped", () => {
    const harness = pacingNow(ASYSTOLE, { setup: pacingProfile({ currentMa: 40 }) });
    padsOff(harness, ASYSTOLE);
    expect(selectScreen(snapshotOf(harness))).toBe("SC-045");
    expect(pacingScreenOf(snapshotOf(harness))).toBeUndefined();
    const keys = selectMessageState(snapshotOf(harness)).active.map((message) => message.key);
    expect(keys).toEqual(expect.arrayContaining(["pacerLine", "pacingStopped"]));
    expect(lineOf(harness).params).toMatchObject({ current: 0, rate: 60 });
  });

  it("L15-PAC-028 the messages region is not changed by the line: a stored pacerLine is replaced, not doubled", () => {
    const harness = dialogOpen();
    tap(harness, "home");
    send(harness, { type: "msg.add", key: "pacerLine", params: { rate: 1 } });
    const lines = selectMessageState(snapshotOf(harness)).active.filter(
      (message) => message.key === "pacerLine",
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]?.params).toMatchObject({ rate: 60 });
  });

  it("L15-PAC-034 OQ-345 another status message that came while pacing takes the lower row, the line the upper row", () => {
    const harness = dialogOpen();
    tap(harness, "home");
    send(harness, { type: "msg.add", key: "co2Initializing" });
    const rows = selectMessages(selectMessageState(snapshotOf(harness)));
    expect(rows.lower?.key).toBe("co2Initializing");
    expect(rows.upper?.key).toBe("pacerLine");
  });

  it("L15-PAC-034 OQ-110 the line alone is in the lower row and moves up for a message of the lower row class", () => {
    const harness = dialogOpen();
    tap(harness, "home");
    expect(selectMessages(selectMessageState(snapshotOf(harness)))).toMatchObject({
      upper: undefined,
      lower: { key: "pacerLine" },
    });
    send(harness, { type: "msg.add", key: "pacingInProgress" });
    expect(selectMessages(selectMessageState(snapshotOf(harness)))).toMatchObject({
      upper: { key: "pacerLine" },
      lower: { key: "pacingInProgress" },
    });
  });
});
