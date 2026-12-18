import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { catalogueNode, catalogueText } from "../catalogue.test-support.js";
import { MESSAGE_CATALOGUE, specOf } from "./message-catalogue.js";
import { messageText } from "./message-text.js";

import type { MessageLifetime, MessagePlace } from "./message-spec.js";

const SPEC = import.meta.glob<string>(
  "../../../../docs/devices/monitor-d3/12-messages-and-sounds.md",
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);

/** The locales of the catalogues (MD-28). */
const LOCALES = ["en", "cs", "uk"] as const;

/** One row of the message catalogue tables of 12: one or more keys with their texts. */
interface SpecRow {
  readonly keys: readonly string[];
  readonly texts: readonly string[];
  readonly place: string;
  readonly kind: string;
  readonly lifetime: string;
  readonly use: string;
  readonly owner: string;
}

/** The text of the specification between two headings. */
function between(start: string, end: string): string {
  const text = Object.values(SPEC).join("");
  const from = text.indexOf(`\n${start}\n`);
  const to = text.indexOf(`\n${end}\n`, from + 1);
  expect(from, start).toBeGreaterThanOrEqual(0);
  expect(to, end).toBeGreaterThan(from);
  return text.slice(from, to);
}

/** The code-formatted segments of a table cell. */
function codes(cell: string): readonly string[] {
  return [...cell.matchAll(/`([^`]+)`/gu)].map((match) => match[1] ?? "");
}

/** The rows of the catalogue tables of 12 (the sections "Alarm status and physiological alarms" to "Dialogs"). */
function specRows(): readonly SpecRow[] {
  const section = between("## Message catalogue", "### Texts that are never shown");
  return section.split("\n").flatMap((line): readonly SpecRow[] => {
    const cells = line.split("|").map((cell) => cell.trim());
    const [, keyCell, textCell, place, kind, , lifetime, use, owner] = cells;
    const keys = codes(keyCell ?? "");
    if (keys.length === 0 || keys.some((key) => key.includes(" "))) {
      return [];
    }
    return [
      {
        keys,
        texts: codes(textCell ?? ""),
        place: place ?? "",
        kind: kind ?? "",
        lifetime: lifetime ?? "",
        use: use ?? "",
        owner: owner ?? "",
      },
    ];
  });
}

/** The parameter labels of the limit alarm keys `hrTooHigh` .. `awrrTooLow` (D3-MSG-020): the row of the specification names the first and the last key. */
const LIMIT_LABELS: Readonly<Record<string, string>> = {
  hr: "HR",
  pr: "PR",
  spo2: "SpO2",
  nibpSys: "NIBP Sys",
  nibpMean: "NIBP Mean",
  nibpDia: "NIBP Dia",
  etco2: "EtCO2",
  fico2: "FiCO2",
  awrr: "awRR",
};

/** The key of the limit alarm of a parameter and a side. */
function limitKey(parameter: string, side: "High" | "Low"): string {
  return `${parameter}Too${side}`;
}

/** The row of the limit alarms (D3-MSG-020), expanded: one key and one text for each combination of the labels of 05. */
function limitRow(row: SpecRow): SpecRow {
  const keys = Object.keys(LIMIT_LABELS).flatMap((parameter) =>
    parameter === "fico2"
      ? [limitKey(parameter, "High")]
      : [limitKey(parameter, "High"), limitKey(parameter, "Low")],
  );
  const texts = Object.entries(LIMIT_LABELS).flatMap(([parameter, label]) =>
    parameter === "fico2" ? [`${label} Too High`] : [`${label} Too High`, `${label} Too Low`],
  );
  return { ...row, keys, texts };
}

/** The row that holds a key; the range row `hrTooHigh .. awrrTooLow` holds every combination. */
function rowOf(key: string): SpecRow | undefined {
  return specRows()
    .map((row) => (row.keys.includes("hrTooHigh") ? limitRow(row) : row))
    .find((row) => row.keys.includes(key));
}

/** The place the model names for a column value of the specification. */
const PLACE_OF: Readonly<Record<string, MessagePlace>> = {
  phys: "physAlarmArea",
  tech: "techAlarmArea",
  prompt: "promptArea",
  therapy: "therapyPrompt",
  pacer: "pacerStatus",
  param: "param",
  dialog: "dialog",
};

/** The first place of a cell: a text that two windows show (`Connect Pads Cable`) lists both; this model draws the therapy prompt of the AED and the pacer window the same texts through `pacer-messages.ts`. */
function firstPlaceOf(cell: string): string {
  return cell.split(",")[0]?.trim() ?? "";
}

/** The lifetime the specification names, as the model states it. */
function lifetimeOf(text: string): MessageLifetime {
  const timed = /^timed (\d+) s$/u.exec(text);
  if (timed !== null) {
    return { type: "timed", durationMs: Number(timed[1]) * 1000 };
  }
  if (text.startsWith("until ")) {
    return { type: "until", event: text.slice("until ".length) };
  }
  return text === "per 05" ? { type: "alarm" } : { type: "while" };
}

describe("MonitorD3 message catalogue", () => {
  it("D3-MSG-009 reads the tables of the specification: every key of the model is a row, each with its own key", () => {
    expect(MESSAGE_CATALOGUE.map((spec) => spec.key)).toEqual([
      "notImplemented",
      "lowBattery",
      "noBattery",
      "batteryDepleted",
      "ecgLeadOff",
      "ecgLlLeadOff",
      "ecgLaLeadOff",
      "ecgRaLeadOff",
      "ecgVLeadOff",
      "padsPaddlesOff",
      "learningEcg",
      "co2Zeroing",
      "co2Startup",
      "nibpLooseCuff",
      "nibpAirLeak",
      "nibpWeakSignal",
      "nibpExcessiveMotion",
      "nibpTimeOut",
      "nibpResetForErr",
      "nibpMeasureFailed",
      "pressTheNibpButton",
      "selectEnergy",
      "chargingTo",
      "doNotTouchPatient",
      "pressShockButton",
      "chargeRemoved",
      "energyChangedRecharge",
      "shockDelivered",
      "energyDelivered",
      "impedanceTooHigh",
      "rWaveNotDetected",
      "connectPadsCable",
      "applyPads",
      "analyzing",
      "shockAdvised",
      "noShockAdvised",
      "monitoring",
      "paused",
      "ifNeededBeginCpr",
      "pacing",
      "fourToOnePacing",
      "applyEcgElectrodes",
      "hrTooHigh",
      "hrTooLow",
      "prTooHigh",
      "prTooLow",
      "spo2TooHigh",
      "spo2TooLow",
      "nibpSysTooHigh",
      "nibpSysTooLow",
      "nibpMeanTooHigh",
      "nibpMeanTooLow",
      "nibpDiaTooHigh",
      "nibpDiaTooLow",
      "etco2TooHigh",
      "etco2TooLow",
      "fico2TooHigh",
      "awrrTooHigh",
      "awrrTooLow",
      "asystole",
      "vFibVTach",
      "vTach",
      "ventBrady",
      "extremeTachy",
      "extremeBrady",
      "spo2Desat",
      "noPulse",
      "co2Apnea",
      "ecgNoise",
      "spo2SensorOff",
      "padsCableOff",
      "padsOff",
      "pacerStoppedAbnormally",
      "alarmOff",
      "alarmPauseMin",
    ]);
    expect(new Set(MESSAGE_CATALOGUE.map((spec) => spec.textKey)).size).toBe(75);
    for (const spec of MESSAGE_CATALOGUE) {
      expect(rowOf(spec.key), spec.key).toBeDefined();
      expect(spec.textKey).toBe(`device.monitorD3.msg.${spec.key}`);
    }
  });

  it("D3-MSG-009 D3-MSG-011 has the exact English text, casing and punctuation of the table row for every key, in the catalogue en", () => {
    for (const spec of MESSAGE_CATALOGUE) {
      const row = rowOf(spec.key);
      const index = row?.keys.indexOf(spec.key) ?? -1;
      const expected = row?.texts.at(index);
      expect(expected, spec.key).toBeDefined();
      // The spec writes the number of a text as `<n>`; the catalogue as the placeholder `{n}`.
      expect(catalogueText("en", spec.textKey)?.replaceAll("{n}", "<n>"), spec.key).toBe(expected);
    }
    expect(catalogueText("en", "device.monitorD3.msg.notImplemented")).toBe("Not Implemented");
    expect(catalogueText("en", "device.monitorD3.msg.batteryDepleted")).toBe(
      "Battery Depleted! System will shut down immediately. Connect to AC mains or replace battery.",
    );
  });

  it("D3-MSG-011 has every key in English, Czech and Ukrainian, trimmed and not empty, with the Ukrainian text in Cyrillic", () => {
    for (const spec of MESSAGE_CATALOGUE) {
      for (const locale of LOCALES) {
        const text = catalogueText(locale, spec.textKey);
        expect(text?.length ?? 0, `${locale} ${spec.key}`).toBeGreaterThan(0);
        expect(text, `${locale} ${spec.key}`).toBe(text?.trim());
      }
      expect(catalogueText("uk", spec.textKey), spec.key).toMatch(/[Ѐ-ӿ]/u);
      expect(catalogueText("cs", spec.textKey), spec.key).not.toBe(
        catalogueText("en", spec.textKey),
      );
    }
  });

  it("D3-MSG-011 shows the text in the language of the translator, so the screen language of the profile in force decides", () => {
    for (const [locale, text] of [
      ["en", "Low Battery"],
      ["cs", "Slabá baterie"],
      ["uk", "Низький заряд батареї"],
    ] as const) {
      expect(messageText("lowBattery", createTranslator({ locale, catalogues }))).toBe(text);
    }
  });

  it("D3-MSG-009 gives the code table the place, kind, lifetime and use of every row of the specification", () => {
    for (const spec of MESSAGE_CATALOGUE) {
      const row = rowOf(spec.key);
      expect(row, spec.key).toBeDefined();
      expect(spec.place, spec.key).toBe(PLACE_OF[firstPlaceOf(row?.place ?? "")]);
      expect(spec.kind, spec.key).toBe(row?.kind);
      expect(spec.lifetime, spec.key).toEqual(lifetimeOf(row?.lifetime ?? ""));
      expect(spec.use, spec.key).toBe(row?.use);
      expect(row?.owner.startsWith(spec.owner), spec.key).toBe(true);
    }
  });

  it("D3-MSG-010 no catalogue text carries a level mark or the acknowledgement mark: those are added by 05", () => {
    for (const spec of MESSAGE_CATALOGUE) {
      for (const locale of LOCALES) {
        const text = catalogueText(locale, spec.textKey) ?? "";
        expect(text, `${locale} ${spec.key}`).not.toMatch(/^[*√]/u);
        expect(text, `${locale} ${spec.key}`).not.toContain("***");
        expect(text, `${locale} ${spec.key}`).not.toContain("√");
      }
    }
  });

  it("D3-MSG-014 no key exists for a text without an entry: every key of the message family has a row in the specification, in every language", () => {
    for (const locale of LOCALES) {
      const family = catalogueNode(locale, "device.monitorD3.msg");
      const keys = Object.keys(typeof family === "object" ? family : {});
      expect(keys, locale).toEqual(
        expect.arrayContaining(MESSAGE_CATALOGUE.map((spec) => spec.key)),
      );
      expect(
        keys.filter((key) => rowOf(key) === undefined),
        locale,
      ).toEqual([]);
    }
  });

  it("D3-MSG-014 marks the use of the rows as the specification does: the v1 rows and the owner rows (noBattery, the four named lead-off texts, learningEcg, the two CO2 prompts, the seven NIBP conditions, `R-Wave Not Detected`)", () => {
    expect(MESSAGE_CATALOGUE.map((spec) => spec.use)).toEqual([
      "v1",
      "v1",
      "owner",
      "v1",
      "v1",
      "owner",
      "owner",
      "owner",
      "owner",
      "v1",
      "owner",
      "owner",
      "owner",
      "owner",
      "owner",
      "owner",
      "owner",
      "owner",
      "owner",
      "owner",
      "v1",
      "v1",
      "v1",
      "v1",
      "v1",
      "v1",
      "v1",
      "v1",
      "v1",
      "v1",
      "owner",
      ...Array.from({ length: 8 }, () => "v1"),
      "v1",
      "v1",
      "v1",
      ...Array.from({ length: 17 }, () => "v1"),
      ...Array.from({ length: 9 }, () => "owner"),
      "owner",
      "v1",
      ...Array.from({ length: 3 }, () => "owner"),
      "v1",
      "v1",
    ]);
    expect(specOf("rWaveNotDetected")?.use).toBe("owner");
    expect(specOf("noBattery")?.use).toBe("owner");
    expect(specOf("pressTheNibpButton")?.use).toBe("v1");
    expect(specOf("unknown")).toBeUndefined();
  });

  it("D3-MSG-011 shows the key itself for a key that is not in the catalogue", () => {
    const translator = createTranslator({ locale: "en", catalogues });
    expect(messageText("missing", translator)).toBe("missing");
  });
});
