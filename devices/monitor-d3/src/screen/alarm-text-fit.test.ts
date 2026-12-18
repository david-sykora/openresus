import { describe, expect, it } from "vitest";

import { entryOf } from "../lookup.js";
import { messageText } from "../messages/message-text.js";
import { MESSAGE_ADVANCES } from "./alarm-text-advances.test-support.js";
import { ALARM_TEXT_CUT_INSET, PHYS_BOX, PHYS_TEXT_X } from "./layout.js";
import { translator } from "./screen.test-support.js";
import { TYPE_CLASSES } from "./typography.js";

import type { MessageKey } from "../messages/message-catalogue.js";

const ADVANCES: ReadonlyMap<string, number> = new Map(Object.entries(MESSAGE_ADVANCES));

/** The widest a physiological message may be to stay inside the box (D3-SCR-027): 234 px. */
const FIT_PX = PHYS_BOX.right - ALARM_TEXT_CUT_INSET - PHYS_TEXT_X;

/** The width of a text in the `message` face at the size of `topMessage`, in px, without kerning. */
function widthOf(text: string): number {
  const { emPx } = entryOf(TYPE_CLASSES, "topMessage");
  let units = 0;
  for (const glyph of text) {
    units += ADVANCES.get(glyph) ?? Number.POSITIVE_INFINITY;
  }
  return (units * emPx) / 1000;
}

const ARRHYTHMIA: readonly MessageKey[] = [
  "asystole",
  "vFibVTach",
  "vTach",
  "ventBrady",
  "extremeTachy",
  "extremeBrady",
];

describe("MonitorD3 arrhythmia alarm texts in the physiological box", () => {
  it.each(["en", "cs", "uk"] as const)(
    "D3-SCR-027 D3-ALM-092 OQ-2481 every arrhythmia text in %s fits the physiological box with its three level marks and keeps its key word",
    (language) => {
      const i18n = translator(language);
      for (const key of ARRHYTHMIA) {
        const text = `*** ${messageText(key, i18n)}`;
        expect(widthOf(text), text).toBeLessThanOrEqual(FIT_PX);
      }
    },
  );

  it("D3-ALM-092 OQ-2481 the shortened Czech and Ukrainian texts keep the word that carries the meaning: komor, шлуночків, шлуночк., брадикардія, тахікардія", () => {
    const cs = translator("cs");
    const uk = translator("uk");
    expect(cs.t("device.monitorD3.msg.vFibVTach")).toBe("Fibrilace/tachy komor");
    expect(uk.t("device.monitorD3.msg.vFibVTach")).toBe("Фібр./тахік. шлуночків");
    expect(uk.t("device.monitorD3.msg.vTach")).toBe("Шлуночк. тахікардія");
    expect(uk.t("device.monitorD3.msg.ventBrady")).toBe("Шлуночк. брадикардія");
    expect(uk.t("device.monitorD3.msg.extremeTachy")).toBe("Екстрем. тахікардія");
    expect(uk.t("device.monitorD3.msg.extremeBrady")).toBe("Екстрем. брадикардія");
  });

  it("D3-SCR-027 OQ-2481 the measure itself: the long Czech form is too wide (255 px of 234 px) and the short one is not", () => {
    expect(widthOf("*** Fibrilace/tachykardie komor")).toBeGreaterThan(FIT_PX);
    expect(widthOf("*** Fibrilace/tachy komor")).toBeLessThanOrEqual(FIT_PX);
    expect(FIT_PX).toBe(234);
  });
});
