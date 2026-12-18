import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { formatHotspotEvent } from "./hotspot-event.js";

const english = createTranslator({ locale: "en", catalogues });
const czech = createTranslator({ locale: "cs", catalogues });

describe("formatHotspotEvent", () => {
  it("formats the ID followed by the event kind in English", () => {
    expect(formatHotspotEvent(english, { id: "power_button_outline", kind: "down" })).toBe(
      "power_button_outline down",
    );
    expect(formatHotspotEvent(english, { id: "power_button_outline", kind: "up" })).toBe(
      "power_button_outline up",
    );
    expect(formatHotspotEvent(english, { id: "power_button_outline", kind: "click" })).toBe(
      "power_button_outline click",
    );
  });

  it("formats events in Czech", () => {
    expect(formatHotspotEvent(czech, { id: "shock_button_outline", kind: "down" })).toBe(
      "shock_button_outline stisknuto",
    );
  });
});
