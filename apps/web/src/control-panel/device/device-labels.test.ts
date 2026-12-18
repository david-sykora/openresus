import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { SetupProfileSummarySchema } from "@openresus/protocol";
import type { EcgLeadSet, ElectrodeId } from "@openresus/protocol";

import { findDeviceDefinition } from "../../devices/registry.js";
import { BATTERY_LEVEL_OPTIONS } from "./battery-levels.js";
import {
  batteryLabelOf,
  cableLabelOf,
  cableOptionLabelOf,
  electrodeHintTextOf,
  modeLabelOf,
  startModeLabelOf,
  statusProfileName,
} from "./device-labels.js";
import { electrodeHintOf } from "./ecg-leads.js";

const LEADS = findDeviceDefinition("monitor-l15")?.ecgLeads;
const { t } = createTranslator({ locale: "en", catalogues });
const { t: cs } = createTranslator({ locale: "cs", catalogues });

describe("device-labels", () => {
  it("DV-02 maps known modes and falls back to the raw mode string", () => {
    expect(modeLabelOf(t, "aed")).toBe("AED");
    expect(modeLabelOf(t, "manual")).toBe("Manual");
    expect(modeLabelOf(t, "advisory")).toBe("Advisory");
    expect(modeLabelOf(t, "archives")).toBe("Archives");
    expect(modeLabelOf(t, "custom")).toBe("custom");
    expect(startModeLabelOf(t, "manual")).toBe("Manual");
  });

  it("DV-02 uses a listed profile name or the raw id", () => {
    const summary = SetupProfileSummarySchema.parse({
      id: "factory",
      deviceId: "monitor-l15",
      builtin: true,
      nameKey: "controlPanel.setupProfiles.builtin.factory",
    });
    expect(statusProfileName(t, undefined, "orphan")).toBe("orphan");
    expect(statusProfileName(t, summary, "factory").length).toBeGreaterThan(0);
  });

  it("DV-03 and DV-04 label cables and batteries", () => {
    expect(cableLabelOf(t, "none")).toBe("None");
    expect(cableLabelOf(t, "limb3")).toBe("3 leads");
    expect(cableLabelOf(t, "limb5")).toBe("5 leads");
    expect(cableLabelOf(t, "twelveLead")).toBe("12 leads");
    expect(BATTERY_LEVEL_OPTIONS.map((level) => batteryLabelOf(t, level))).toEqual([
      "Absent",
      "100 %",
      "84 %",
      "50 %",
      "20 % · low",
      "5 % · almost empty",
      "0 %",
    ]);
  });

  it("EL-03 labels the cable options in en and cs", () => {
    const sets = ["none", "limb3", "limb5", "twelveLead"] as const;
    expect(sets.map((set) => cableOptionLabelOf(t, set))).toEqual([
      "None",
      "3 leads",
      "5 leads",
      "12 leads",
    ]);
    expect(sets.map((set) => cableOptionLabelOf(cs, set))).toEqual([
      "Žádný",
      "3 svody",
      "5 svodů",
      "12 svodů",
    ]);
  });

  it("EL-07 words the hint line", () => {
    const text = (electrode: ElectrodeId | undefined, set: EcgLeadSet): string =>
      electrodeHintTextOf(cs, electrodeHintOf(electrode, set, LEADS), electrode);
    expect(text(undefined, "limb3")).toBe("Vyber elektrodu a uvidíš, které svody ovlivní.");
    expect(text("RA", "limb3")).toBe("RA ovlivní svody I a II.");
    expect(text("LL", "limb5")).toBe("LL ovlivní svody II, III, aVR, aVL, aVF a V1.");
    expect(text("RL", "limb5")).toBe(
      "RL je referenční elektroda a nepatří k žádnému svodu. Některé monitory její odpojení hlásí a MonitorB8 při něm nevyhlašuje alarmy srdeční frekvence a arytmií.",
    );
    expect(text("V", "limb5")).toBe(
      "Hrudní elektroda ovlivní jen svůj hrudní svod, pokud ho monitor nabízí.",
    );
    expect(electrodeHintTextOf(t, electrodeHintOf("LA", "limb3", LEADS), "LA")).toBe(
      "LA affects leads I and III.",
    );
  });

  it("CC-06 words the modes of MonitorC3 with the shared mode word for manual", () => {
    expect(modeLabelOf(t, "monitoring")).toBe("Monitoring");
    expect(modeLabelOf(t, "pacer")).toBe("Pacing");
    expect(modeLabelOf(cs, "monitoring")).toBe("Monitorování");
    expect(modeLabelOf(cs, "pacer")).toBe("Kardiostimulace");
    expect(modeLabelOf(cs, "manual")).toBe("Manuální");
    expect(modeLabelOf(cs, "aed")).toBe("AED");
  });

  it("CC-05 C3-PWR-064 shows every level of the list as a plain percentage without the hint words", () => {
    const plain = BATTERY_LEVEL_OPTIONS.map((level) => batteryLabelOf(t, level, false));
    expect(plain).toEqual(["Absent", "100 %", "84 %", "50 %", "20 %", "5 %", "0 %"]);
    expect(BATTERY_LEVEL_OPTIONS.map((level) => batteryLabelOf(cs, level, false))).toEqual([
      "Chybí",
      "100 %",
      "84 %",
      "50 %",
      "20 %",
      "5 %",
      "0 %",
    ]);
    expect(batteryLabelOf(t, 20)).toBe("20 % · low");
    expect(batteryLabelOf(t, 5, true)).toBe("5 % · almost empty");
  });
});
