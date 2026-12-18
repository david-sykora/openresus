import { describe, expect, it } from "vitest";

import { catalogues, createTranslator, extractPlaceholders } from "@openresus/i18n";

import { catalogueOf } from "./catalogue.test-support.js";
import { BOLD_ADVANCES, REGULAR_ADVANCES } from "./font-advances.test-support.js";
import {
  chargeButtonText,
  defibrillationStatusText,
  nibpButtonText,
  nibpLabelText,
  nibpMeanText,
  nibpStatusText,
  pacingButtonText,
  pacingStateText,
} from "./screen/screen-texts.js";

const SPEC_FILES = import.meta.glob<string>("../../../docs/devices/monitor-g1/02-screen.md", {
  query: "?raw",
  import: "default",
  eager: true,
});
const SPEC = Object.values(SPEC_FILES).join("");

/** The Czech texts by key (G1-SCR-037). */
const CZECH: Readonly<Record<string, string>> = {
  name: "MonitorG1",
  "screen.heading": "Monitor-defibrilátor",
  "ecg.title": "EKG",
  "ecg.leads": "Svod EKG",
  "ecg.lead.pads": "Elektr.",
  "ecg.lead.ii": "II",
  "ecg.rateLabel": "TF /min",
  "spo2.title": "SpO₂",
  "spo2.label": "SpO₂ %",
  "spo2.pulse": "Puls {value} /min",
  "co2.title": "CO₂",
  "co2.label": "EtCO₂ mmHg",
  "co2.resp": "Dech {value} /min",
  "nibp.title": "Tlak (NIBP)",
  "nibp.start": "Změřit tlak",
  "nibp.cancel": "Zrušit měření",
  "nibp.status.idle": "Měří se jen na vyžádání",
  "nibp.status.inflating": "Náběh manžety…",
  "nibp.status.measuring": "Měření…",
  "nibp.status.done": "Poslední měření",
  "nibp.status.failed": "Měření selhalo",
  "nibp.status.noCuff": "Připojte manžetu",
  "nibp.label": "mmHg",
  "nibp.labelCuff": "Manžeta mmHg",
  "nibp.mean": "Střední ({value})",
  "nibp.noValue": "–/–",
  "defi.title": "Defibrilace",
  "defi.syncOff": "SYNC vyp.",
  "defi.syncOn": "SYNC zap.",
  "defi.energyLabel": "Energie",
  "defi.energyValue": "{energy} J",
  "defi.energyDown": "Snížit energii",
  "defi.energyUp": "Zvýšit energii",
  "defi.charge": "Nabít",
  "defi.disarm": "Vybít",
  "defi.shock": "VÝBOJ",
  "defi.status.ready": "Připraveno",
  "defi.status.charging": "Nabíjení… {value} %",
  "defi.status.disarmed": "Vybito bez výboje",
  "defi.status.shock": "Výboj podán: {energy} J",
  "defi.status.shockSync": "Synchronizovaný výboj podán: {energy} J",
  "defi.status.noQrs": "Bez QRS – výboj nepodán",
  "defi.status.noPads": "Připojte elektrody",
  "pace.title": "Stimulace",
  "pace.stateOff": "Vypnuto",
  "pace.stateOn": "● Běží",
  "pace.rateLabel": "Frekvence /min",
  "pace.rateDown": "Snížit frekvenci",
  "pace.rateUp": "Zvýšit frekvenci",
  "pace.currentLabel": "Proud mA",
  "pace.currentDown": "Snížit proud",
  "pace.currentUp": "Zvýšit proud",
  "pace.start": "Spustit stimulaci",
  "pace.stop": "Zastavit stimulaci",
};

/** A `key` and the `text` that follows it (the form of the rows G1-SCR-030 to G1-SCR-035). */
const KEY_AND_TEXT = /`([A-Za-z][A-Za-z0-9.]+)` `([^`]+)`/gu;

/** A remark in parentheses between a `key` and its `text`: `` `defi.energyDown` (accessible name of `−`) `Decrease energy` ``. */
const REMARK_BETWEEN = /` \([^)]*\) `/gu;

/** The `key` `text` pairs of the rows G1-SCR-030 to G1-SCR-035 of the specification. */
function specPairs(): ReadonlyMap<string, string> {
  const pairs = new Map<string, string>();
  for (const line of SPEC.split("\n")) {
    if (/^\|\s*G1-SCR-03[0-5]\s/u.test(line)) {
      for (const match of line.replaceAll(REMARK_BETWEEN, "` `").matchAll(KEY_AND_TEXT)) {
        pairs.set(String(match[1]), String(match[2]));
      }
    }
  }
  return pairs;
}

describe("MonitorG1 catalogues", () => {
  it("G1-SCR-030 G1-SCR-031 G1-SCR-032 G1-SCR-033 G1-SCR-034 G1-SCR-035 the English catalogue holds every screen text of the specification verbatim and nothing else", () => {
    expect(Object.fromEntries(specPairs())).toEqual(Object.fromEntries(catalogueOf("en")));
  });

  it("G1-SCR-037 the Czech catalogue holds the Czech text of every key and nothing else", () => {
    expect(Object.fromEntries(catalogueOf("cs"))).toEqual(CZECH);
  });

  it("G1-SCR-030 the name is MonitorG1 in every locale", () => {
    for (const locale of ["en", "cs", "uk"] as const) {
      expect(catalogueOf(locale).get("name"), locale).toBe("MonitorG1");
    }
  });

  it.each(["cs", "uk"] as const)(
    "G1-SCR-037 the %s catalogue has exactly the keys of the English one, the same placeholders and no empty text",
    (locale) => {
      const reference = catalogueOf("en");
      const own = catalogueOf(locale);
      expect([...own.keys()].sort()).toEqual([...reference.keys()].sort());
      for (const [key, text] of own) {
        expect(text.trim(), key).not.toBe("");
        expect([...extractPlaceholders(text)].sort(), key).toEqual(
          [...extractPlaceholders(reference.get(key) ?? "")].sort(),
        );
      }
    },
  );

  it("G1-SCR-037 the generated modules carry the three catalogues: every key is a typed translation key and renders in every locale", () => {
    for (const locale of ["en", "cs", "uk"] as const) {
      expect(Object.keys(catalogues)).toContain(locale);
      const i18n = createTranslator({ locale, catalogues });
      expect(i18n.t("device.monitorG1.name")).toBe("MonitorG1");
      expect(i18n.t("device.monitorG1.ecg.title")).toBe(catalogueOf(locale).get("ecg.title"));
      expect(i18n.t("device.monitorG1.defi.energyValue", { energy: "200" })).toBe(
        catalogueOf(locale).get("defi.energyValue")?.replace("{energy}", "200"),
      );
    }
  });

  it("OQ-2602 G1-SCR-035 the running state keeps the bullet of the specification in every locale, although the bundled faces have no glyph for it", () => {
    for (const locale of ["en", "cs", "uk"] as const) {
      expect(catalogueOf(locale).get("pace.stateOn"), locale).toMatch(/^● /u);
    }
    expect(Object.keys(REGULAR_ADVANCES)).not.toContain("●");
    expect(Object.keys(BOLD_ADVANCES)).not.toContain("●");
  });

  it("G1-SCR-036 the decorative glyphs and the dash are not catalogue texts and the dash is the en dash", () => {
    const keys = [...catalogueOf("en").keys()];
    expect(keys.filter((key) => /glyph|minus|plus|dash/iu.test(key))).toEqual([]);
    expect(catalogueOf("cs").get("nibp.noValue")).toBe("–/–");
    expect(catalogueOf("cs").get("nibp.noValue")?.codePointAt(0)).toBe(0x2013);
    expect(catalogueOf("cs").get("defi.status.noQrs")).toContain("–");
  });

  it("G1-SCR-030 to G1-SCR-035 every text function of the screen gives the text of its key in every locale, with the numbers filled in", () => {
    for (const locale of ["en", "cs", "uk"] as const) {
      const i18n = createTranslator({ locale, catalogues });
      const texts = catalogueOf(locale);
      expect(chargeButtonText(i18n, "charge")).toBe(texts.get("defi.charge"));
      expect(chargeButtonText(i18n, "disarm")).toBe(texts.get("defi.disarm"));
      expect(nibpButtonText(i18n, "start")).toBe(texts.get("nibp.start"));
      expect(nibpButtonText(i18n, "cancel")).toBe(texts.get("nibp.cancel"));
      expect(nibpLabelText(i18n, "value")).toBe(texts.get("nibp.label"));
      expect(nibpLabelText(i18n, "cuff")).toBe(texts.get("nibp.labelCuff"));
      expect(pacingStateText(i18n, "off")).toBe(texts.get("pace.stateOff"));
      expect(pacingStateText(i18n, "running")).toBe(texts.get("pace.stateOn"));
      expect(pacingStateText(i18n, "noPads")).toBe(texts.get("defi.status.noPads"));
      expect(pacingButtonText(i18n, false)).toBe(texts.get("pace.start"));
      expect(pacingButtonText(i18n, true)).toBe(texts.get("pace.stop"));
      expect(nibpMeanText(i18n, 93.4)).toBe(texts.get("nibp.mean")?.replace("{value}", "93"));
      for (const kind of ["idle", "inflating", "measuring", "done", "failed", "noCuff"] as const) {
        expect(nibpStatusText(i18n, kind), kind).toBe(texts.get(`nibp.status.${kind}`));
      }
      expect(defibrillationStatusText(i18n, { kind: "charging", percent: 48 })).toBe(
        texts.get("defi.status.charging")?.replace("{value}", "48"),
      );
      expect(defibrillationStatusText(i18n, { kind: "shock", energyJ: 360 })).toBe(
        texts.get("defi.status.shock")?.replace("{energy}", "360"),
      );
      expect(defibrillationStatusText(i18n, { kind: "shockSync", energyJ: 50 })).toBe(
        texts.get("defi.status.shockSync")?.replace("{energy}", "50"),
      );
      for (const kind of ["ready", "disarmed", "noQrs", "noPads"] as const) {
        expect(defibrillationStatusText(i18n, { kind }), kind).toBe(
          texts.get(`defi.status.${kind}`),
        );
      }
    }
  });
});
