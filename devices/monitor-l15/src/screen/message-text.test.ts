import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { MONITOR_L15_LANGUAGES } from "@openresus/protocol";

import { MESSAGE_CATALOGUE } from "../messages/index.js";
import { messageText } from "./message-text.js";

import type { MessageKey } from "../messages/index.js";

const PARAMS = {
  counter: 3,
  energy: 150,
  battery: 2,
  site: "Site 1",
  setting: "30:2",
  ratio: "30:2",
  label: "HR",
  time: "10:15",
  mode: "Demand",
  rate: 70,
  current: 80,
  port: "P1",
  limit: "120",
} as const;

function message(key: MessageKey): Parameters<typeof messageText>[1] {
  return { key, params: PARAMS, expiresAtMs: undefined, seq: 1 };
}

const keys = Object.keys(MESSAGE_CATALOGUE).map((key) => key as MessageKey);

describe("messageText", () => {
  it.each(MONITOR_L15_LANGUAGES)(
    "L15-MSG-004 translates every catalogue message in %s",
    (locale) => {
      const translator = createTranslator({ locale, catalogues });
      for (const key of keys) {
        const shown = messageText(translator, message(key));
        expect(shown, key).not.toContain("device.monitorL15.msg.");
        expect(shown, key).not.toContain("{");
        expect(shown.length, key).toBeGreaterThan(0);
      }
    },
  );

  it("L15-MSG-004 fills the placeholders from the message parameters", () => {
    const translator = createTranslator({ locale: "en", catalogues });
    expect(messageText(translator, message("replaceBattery"))).toBe("Replace battery 2");
    expect(messageText(translator, message("chargingTo"))).toContain("150");
  });

  it.each([
    ["adultNoAirway", "30:2", "CPR: Adult - No Airway 30:2"],
    ["adultAirway", "10:1", "CPR: Adult - Airway 10:1"],
    ["youthNoAirway", "15:2", "CPR: Youth - No Airway 15:2"],
    ["youthAirway", "10:1", "CPR: Youth - Airway 10:1"],
  ])("L15-CPR-013 shows the setting %s as the menu entry text", (setting, ratio, text) => {
    const translator = createTranslator({ locale: "en", catalogues });
    expect(
      messageText(translator, {
        key: "cprRatio",
        params: { setting, ratio },
        expiresAtMs: undefined,
        seq: 1,
      }),
    ).toBe(text);
  });

  it("L15-MSG-004 shows a message without placeholders as it is", () => {
    const translator = createTranslator({ locale: "en", catalogues });
    expect(messageText(translator, message("syncMode"))).toBe("Sync Mode");
  });
});
