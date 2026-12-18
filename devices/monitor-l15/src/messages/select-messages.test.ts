import { describe, expect, it } from "vitest";

import { selectMessages } from "./select-messages.js";

import type { MessageKey } from "./catalogue.js";
import type { ActiveMessage } from "./select-messages.js";

function message(key: MessageKey, seq: number): ActiveMessage {
  return { key, params: {}, expiresAtMs: undefined, seq };
}

interface RowKeys {
  readonly upper: MessageKey | undefined;
  readonly lower: MessageKey | undefined;
}

function keysOf(active: readonly ActiveMessage[]): RowKeys {
  const selection = selectMessages({ active });
  return { upper: selection.upper?.key, lower: selection.lower?.key };
}

describe("selectMessages", () => {
  it("L15-MSG-005 shows nothing when no message is active", () => {
    expect(selectMessages({ active: [] })).toEqual({
      upper: undefined,
      lower: undefined,
      panel: [],
    });
  });

  it("L15-SCR-020 L15-MSG-003 puts a single message in the lower row", () => {
    expect(keysOf([message("pacerLine", 1)])).toEqual({ upper: undefined, lower: "pacerLine" });
    expect(keysOf([message("leadOff", 1)])).toEqual({ upper: undefined, lower: "leadOff" });
  });

  it("L15-SCR-020 leaves both rows empty when no message is active", () => {
    expect(keysOf([])).toEqual({ upper: undefined, lower: undefined });
  });

  it("L15-MSG-003 puts the status line over an alarm message (pacer line over Pacing Stopped)", () => {
    expect(keysOf([message("pacingStopped", 1), message("pacerLine", 2)])).toEqual({
      upper: "pacerLine",
      lower: "pacingStopped",
    });
    expect(keysOf([message("pacerLine", 1), message("pacingStopped", 2)])).toEqual({
      upper: "pacerLine",
      lower: "pacingStopped",
    });
  });

  it("L15-MSG-003 puts Sync Mode over a prompt such as Disarming or Cannot Charge", () => {
    expect(keysOf([message("syncMode", 1), message("disarming", 2)])).toEqual({
      upper: "syncMode",
      lower: "disarming",
    });
    expect(keysOf([message("cannotCharge", 3), message("syncMode", 1)])).toEqual({
      upper: "syncMode",
      lower: "cannotCharge",
    });
  });

  it("L15-MSG-001 L15-MSG-003 orders the classes prompt, alarm, status, info", () => {
    expect(keysOf([message("transmissionCompleted", 9), message("leadOff", 1)])).toEqual({
      upper: "transmissionCompleted",
      lower: "leadOff",
    });
    expect(keysOf([message("leadOff", 9), message("disarming", 1)])).toEqual({
      upper: "leadOff",
      lower: "disarming",
    });
    expect(
      keysOf([message("leadOff", 1), message("disarming", 9), message("syncMode", 5)]),
    ).toEqual({ upper: "leadOff", lower: "disarming" });
  });

  it("L15-MSG-003 treats the newest message of a class as the more urgent", () => {
    expect(keysOf([message("leadOff", 1), message("pacingStopped", 2)])).toEqual({
      upper: "leadOff",
      lower: "pacingStopped",
    });
    expect(keysOf([message("leadOff", 3), message("pacingStopped", 2)])).toEqual({
      upper: "pacingStopped",
      lower: "leadOff",
    });
    expect(keysOf([message("syncMode", 1), message("paused", 2)])).toEqual({
      upper: "syncMode",
      lower: "paused",
    });
  });

  it("L15-MSG-003 keeps a lower-row message in row 2 whatever else is shown", () => {
    expect(keysOf([message("pacerLine", 5), message("transmissionCompleted", 1)])).toEqual({
      upper: "pacerLine",
      lower: "transmissionCompleted",
    });
    expect(keysOf([message("transmissionCompleted", 1), message("pacerLine", 5)])).toEqual({
      upper: "pacerLine",
      lower: "transmissionCompleted",
    });
  });

  it("L15-MSG-003 OQ-110 shows only the two most urgent of more than two messages", () => {
    expect(
      keysOf([
        message("syncMode", 4),
        message("transmissionCompleted", 5),
        message("leadOff", 1),
        message("pacerLine", 3),
      ]),
    ).toEqual({ upper: "syncMode", lower: "leadOff" });
  });

  it("L15-MSG-005 is independent of the order of the active list", () => {
    const first = message("leadOff", 1);
    const second = message("syncMode", 2);
    const third = message("disarming", 3);
    expect(keysOf([first, second, third])).toEqual(keysOf([third, second, first]));
  });

  it("L15-MSG-007 draws panel messages inside their panel and takes no row for them", () => {
    const selection = selectMessages({
      active: [message("pushShock", 2), message("pushAnalyze", 1), message("pacerLine", 3)],
    });
    expect(selection.panel.map((entry) => entry.key)).toEqual(["pushAnalyze", "pushShock"]);
    expect(selection.upper).toBeUndefined();
    expect(selection.lower?.key).toBe("pacerLine");
  });

  it("L15-MSG-007 leaves both rows empty when only panel messages are active", () => {
    const selection = selectMessages({ active: [message("titleAedMode", 1)] });
    expect(selection.lower).toBeUndefined();
    expect(selection.panel).toHaveLength(1);
  });

  it("L15-MSG-009 carries the parameters of the message to the view", () => {
    const active: ActiveMessage = {
      key: "batteryLow",
      params: { battery: 2 },
      expiresAtMs: undefined,
      seq: 1,
    };
    expect(selectMessages({ active: [active] }).lower?.params).toEqual({ battery: 2 });
  });
});
