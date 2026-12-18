import { describe, expect, it } from "vitest";

import { MAX_MESSAGE_KEY_LENGTH, MessageKeySchema } from "./message-key.js";

describe("MessageKeySchema", () => {
  it.each([
    "controlPanel.events.item.adrenaline",
    "controlPanel.checklist.alsAdult.title",
    "common.app",
    "a.b",
  ])("accepts the key %s", (key) => {
    expect(MessageKeySchema.safeParse(key).success).toBe(true);
  });

  it.each([
    "",
    "controlPanel",
    "controlPanel.",
    ".controlPanel",
    "control..panel",
    "ControlPanel.events",
    "controlPanel.Events",
    "controlPanel.1events",
    "control-panel.events",
    "controlPanel.events item",
    "controlPanel.événement",
  ])("rejects the key %j", (key) => {
    expect(MessageKeySchema.safeParse(key).success).toBe(false);
  });

  it("accepts the longest key and rejects one character more", () => {
    const longest = `a.${"b".repeat(MAX_MESSAGE_KEY_LENGTH - 2)}`;

    expect(MessageKeySchema.safeParse(longest).success).toBe(true);
    expect(MessageKeySchema.safeParse(`${longest}b`).success).toBe(false);
  });

  it("rejects what is not a string", () => {
    expect(MessageKeySchema.safeParse(3).success).toBe(false);
    expect(MessageKeySchema.safeParse(null).success).toBe(false);
  });
});
