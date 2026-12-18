import { describe, expect, it } from "vitest";

import {
  EMPTY_MESSAGES,
  addLine,
  addTechnical,
  removeLine,
  removeTechnical,
  selectLineItem,
} from "./message-model.js";

import type { LineKey } from "./message-keys.js";
import type { MessageState } from "./message-model.js";

function withLines(
  entries: readonly (readonly [LineKey, number, number | undefined])[],
): MessageState {
  return entries.reduce<MessageState>(
    (state, [key, nowMs, durationMs]) => addLine(state, key, {}, nowMs, durationMs),
    EMPTY_MESSAGES,
  );
}

describe("message-line selection", () => {
  it("C3-MSG-015 selects with a pure function: the same state and time give the same item", () => {
    const state = withLines([["powerOff", 0, undefined]]);
    expect(selectLineItem(state, 5)).toEqual(selectLineItem(state, 5));
    expect(selectLineItem(state, 5)?.entry.key).toBe("powerOff");
  });

  it("C3-MSG-017 shows nothing while the line has no content", () => {
    expect(selectLineItem(EMPTY_MESSAGES, 0)).toBeUndefined();
  });

  it.each([
    {
      name: "a prompt over the countdown",
      items: [
        ["systemPowerDown", 0, undefined],
        ["powerOff", 10, undefined],
      ],
      shown: "powerOff",
    },
    {
      name: "a prompt over a notice added later",
      items: [
        ["enterCode", 0, undefined],
        ["notImplemented", 10, undefined],
      ],
      shown: "enterCode",
    },
    {
      name: "the countdown over a notice",
      items: [
        ["notImplemented", 0, undefined],
        ["systemPowerDown", 10, undefined],
      ],
      shown: "systemPowerDown",
    },
    {
      name: "the newest prompt among prompts",
      items: [
        ["powerOff", 0, undefined],
        ["codeInvalid", 10, undefined],
      ],
      shown: "codeInvalid",
    },
  ] as const)("C3-MSG-017 shows $name", ({ items, shown }) => {
    expect(selectLineItem(withLines(items), 20)?.entry.key).toBe(shown);
  });

  it("C3-MSG-017 replaces an item with the same key and makes it the newest of its class", () => {
    const state = addLine(withLines([["codeInvalid", 0, undefined]]), "powerOff", {}, 5);
    const again = addLine(state, "codeInvalid", {}, 6);
    expect(again.line.filter((item) => item.key === "codeInvalid")).toHaveLength(1);
    expect(selectLineItem(again, 7)?.entry.key).toBe("codeInvalid");
  });

  it("C3-MSG-005 ends a timed item at its duration and uses 3 s for the notice (OQ-776)", () => {
    const notice = withLines([["notImplemented", 1000, undefined]]);
    expect(selectLineItem(notice, 3999)?.entry.key).toBe("notImplemented");
    expect(selectLineItem(notice, 4000)).toBeUndefined();
    const custom = withLines([["notImplemented", 1000, 500]]);
    expect(selectLineItem(custom, 1499)?.entry.key).toBe("notImplemented");
    expect(selectLineItem(custom, 1500)).toBeUndefined();
  });

  it("C3-MSG-017 does not show a timed item that ran out under a higher class (OQ-774)", () => {
    const state = withLines([
      ["notImplemented", 0, undefined],
      ["systemPowerDown", 100, undefined],
    ]);
    expect(selectLineItem(state, 2000)?.entry.key).toBe("systemPowerDown");
    const afterCount = removeLine(state, "systemPowerDown");
    expect(selectLineItem(afterCount, 2999)?.entry.key).toBe("notImplemented");
    expect(selectLineItem(afterCount, 3000)).toBeUndefined();
  });

  it("C3-MSG-017 never queues a timed item: it keeps its own end time", () => {
    const state = withLines([
      ["notImplemented", 0, undefined],
      ["powerOff", 1000, undefined],
    ]);
    const entry = state.line.find((item) => item.key === "notImplemented");
    expect(entry?.expiresAt).toBe(3000);
    expect(removeLine(state, "powerOff").line).toHaveLength(1);
  });

  it("C3-MSG-002 draws a prompt as a question except the code entry, the others as information", () => {
    expect(selectLineItem(withLines([["powerOff", 0, undefined]]), 0)?.style).toBe("question");
    expect(selectLineItem(withLines([["codeInvalid", 0, undefined]]), 0)?.style).toBe("question");
    expect(selectLineItem(withLines([["enterCode", 0, undefined]]), 0)?.style).toBe("information");
    expect(selectLineItem(withLines([["systemPowerDown", 0, undefined]]), 0)?.style).toBe(
      "information",
    );
    expect(selectLineItem(withLines([["notImplemented", 0, undefined]]), 0)?.style).toBe(
      "information",
    );
  });

  it("C3-MSG-004 keeps the text of an item under its catalogue key, one text per item", () => {
    const shown = selectLineItem(withLines([["switchOffPacerPowerOff", 0, undefined]]), 0);
    expect(shown?.textKey).toBe("device.monitorC3.msg.switchOffPacerPowerOff");
  });
});

describe("technical text state", () => {
  it("C3-ALM-010 adds a text when its condition starts and removes it when it ends", () => {
    const added = addTechnical(EMPTY_MESSAGES, "batteryLow", 1, {});
    expect(added.technical.map((entry) => entry.key)).toEqual(["batteryLow"]);
    expect(removeTechnical(added, "batteryLow", 1).technical).toEqual([]);
  });

  it("C3-ALM-010 keeps one entry per key and instance and removes every instance without one", () => {
    let state = addTechnical(EMPTY_MESSAGES, "batteryLow", 1, {});
    state = addTechnical(state, "batteryLow", 3, {});
    state = addTechnical(state, "noBatteryInserted", 2, {});
    expect(state.technical).toHaveLength(3);
    expect(removeTechnical(state, "batteryLow", 3).technical.map((e) => e.instance)).toEqual([
      1, 2,
    ]);
    expect(removeTechnical(state, "batteryLow").technical.map((e) => e.key)).toEqual([
      "noBatteryInserted",
    ]);
    expect(removeTechnical(state, "co2SensorLoose").technical).toHaveLength(3);
  });

  it("C3-ALM-009 replaces the values of an active text and makes it the newest (MS02)", () => {
    let state = addTechnical(EMPTY_MESSAGES, "ecgElectrodeLoose", 0, { x: "R" });
    state = addTechnical(state, "ecgElectrodesLoose", 0, {});
    state = addTechnical(state, "ecgElectrodeLoose", 0, { x: "L" });
    const entry = state.technical.find((item) => item.key === "ecgElectrodeLoose");
    expect(entry?.params).toEqual({ x: "L" });
    expect(entry?.seq).toBe(3);
    expect(state.technical).toHaveLength(2);
  });
});
