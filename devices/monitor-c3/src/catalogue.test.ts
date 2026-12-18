import { describe, expect, it } from "vitest";

import { catalogues, extractPlaceholders } from "@openresus/i18n";
import type { MessageTree } from "@openresus/i18n";
import { MONITOR_C3_LANGUAGES } from "@openresus/protocol";

import { child } from "./catalogue.test-support.js";

/** The languages of the device other than the English source (C3-MSG-014). */
const TRANSLATED_LOCALES = MONITOR_C3_LANGUAGES.filter((locale) => locale !== "en");

const SPEC_FILES = import.meta.glob<string>(
  "../../../docs/devices/monitor-c3/12-messages-and-sounds.md",
  { query: "?raw", import: "default", eager: true },
);

/** One key of the message catalogue tables of the specification and its text cell. */
interface CatalogueRow {
  readonly key: string;
  readonly cell: string;
}

const SECTION_START = "## Message catalogue";
const SECTION_END = "## Voice prompts";

/** The texts in backticks of a cell. */
function quoted(cell: string): readonly string[] {
  return [...cell.matchAll(/`[^`]*`/gu)].map((match) => match[0]);
}

/** The rows of the catalogue tables: `| \`key\` | text | ...`; a row can list several keys and their texts. */
function catalogueRows(): readonly CatalogueRow[] {
  const text = Object.values(SPEC_FILES).join("");
  const section = text.slice(text.indexOf(SECTION_START), text.indexOf(SECTION_END));
  return section.split("\n").flatMap((line) => {
    const cells = line.split("|").map((cell) => cell.trim());
    const keyCell = cells[1] ?? "";
    const textCell = cells[2] ?? "";
    const keys = quoted(keyCell).map((key) => key.slice(1, -1));
    if (keys.some((key) => !/^[A-Za-z0-9]+$/u.test(key))) {
      return [];
    }
    const texts = quoted(textCell);
    return keys.map((key, index) => ({
      key,
      cell: keys.length === 1 ? textCell : (texts.at(index) ?? ""),
    }));
  });
}

const ROWS = catalogueRows();

function messages(locale: string): MessageTree {
  const root = Object.entries(catalogues).find(([tag]) => tag === locale)?.[1];
  const node = ["device", "monitorC3", "msg"].reduce<string | MessageTree | undefined>(child, root);
  if (typeof node === "string" || node === undefined) {
    throw new Error(`No message group device.monitorC3.msg in ${locale}`);
  }
  return node;
}

function textOf(locale: string, key: string): string | undefined {
  const node = child(messages(locale), key);
  return typeof node === "string" ? node : undefined;
}

/** The first text in backticks of a cell, `Connect therapy electrodes` for `` `Connect therapy electrodes` ``. */
function specText(cell: string): string {
  return /^`([^`]*)`/u.exec(cell)?.[1] ?? "";
}

/**
 * The i18n form of a placeholder of the specification (C3-MSG-012): `<n>` is `{n}`, `<X>` is `{x}`
 * and `<mode>` keeps its name.
 */
function toMessage(text: string): string {
  return text.replace("<n>", "{n}").replace("<X>", "{x}").replace("<mode>", "{mode}");
}

/** The rows whose cell is one text in backticks. */
const SINGLE_TEXT_ROWS = ROWS.filter(
  (row) => /^`[^`]*`$/u.test(row.cell) && row.key !== "co2NoSensorField",
);

describe("MonitorC3 message catalogue", () => {
  it("C3-MSG-014 reads the catalogue tables of the specification", () => {
    expect(ROWS).toHaveLength(119);
    expect(new Set(ROWS.map((row) => row.key)).size).toBe(119);
  });

  it("C3-MSG-014 OQ-797 has exactly the keys of the specification in English, Czech and Ukrainian", () => {
    const wanted = ROWS.map((row) => row.key).sort();
    for (const locale of MONITOR_C3_LANGUAGES) {
      expect(Object.keys(messages(locale)).sort(), locale).toEqual(wanted);
    }
  });

  it("C3-MSG-011 has the exact English text, casing and punctuation of every single-text key", () => {
    expect(SINGLE_TEXT_ROWS.length).toBe(ROWS.length - 1);
    for (const row of SINGLE_TEXT_ROWS) {
      expect(textOf("en", row.key), row.key).toBe(toMessage(specText(row.cell)));
    }
  });

  it("C3-MSG-011 keeps sentence case, British spelling, hyphens and ellipses of the device wording", () => {
    expect(textOf("en", "shockPerformedCpr")).toBe("Shock performed - Perform CPR");
    expect(textOf("en", "splashSelfTest")).toBe("Performing Self-Test...");
    expect(textOf("en", "pressAnalyse")).toBe("Press Analyse");
    expect(textOf("en", "analysingHeartRhythm")).toBe("Analysing heart rhythm");
    expect(textOf("en", "connectTherapyElectrAlarm")).toBe("Connect therapy electr.");
    expect(textOf("en", "nibpAutoFailed")).toBe("NIBP automeas. failed");
    expect(textOf("en", "enterCode")).toBe("Enter code: _ _ _ _");
  });

  it("C3-MSG-011 writes the two-line texts with a line feed", () => {
    expect(textOf("en", "co2NoSensorField")).toBe("No\nSensor");
    for (const locale of TRANSLATED_LOCALES) {
      expect(textOf(locale, "co2NoSensorField"), locale).toContain("\n");
    }
  });

  it.each(TRANSLATED_LOCALES)(
    "C3-MSG-011 keeps the casing style of the English text in %s: sentence case",
    (locale) => {
      for (const row of SINGLE_TEXT_ROWS) {
        const english = textOf("en", row.key) ?? "";
        const translated = textOf(locale, row.key) ?? "";
        const startsUpper = (text: string): boolean => /^[\p{Lu}\d{(_-]/u.test(text);
        expect(startsUpper(translated), row.key).toBe(startsUpper(english));
        expect(translated.trim(), row.key).toBe(translated);
        expect(translated.length, row.key).toBeGreaterThan(0);
      }
    },
  );

  it("C3-MSG-012 maps the placeholders of the specification to the i18n syntax in every language", () => {
    for (const row of SINGLE_TEXT_ROWS) {
      const wanted = extractPlaceholders(toMessage(specText(row.cell)));
      expect(extractPlaceholders(textOf("en", row.key) ?? ""), row.key).toEqual(wanted);
      for (const locale of TRANSLATED_LOCALES) {
        expect(extractPlaceholders(textOf(locale, row.key) ?? ""), row.key).toEqual(wanted);
      }
    }
    expect(textOf("en", "systemPowerDown")).toBe("System Power-down in {n} sec");
    expect(textOf("en", "ecgElectrodeLoose")).toBe("ECG electrode {x} loose");
    expect(textOf("en", "metronomeMode")).toBe("Metronome: {mode}");
  });

  it("C3-MSG-012 contains no angle-bracket placeholder: every <...> of the specification was mapped", () => {
    for (const row of ROWS) {
      const english = textOf("en", row.key);
      if (english !== undefined) {
        expect(english, row.key).not.toMatch(/<[A-Za-z]+>/u);
      }
    }
  });

  it("C3-MSG-013 uses the long form of the technical texts", () => {
    expect(textOf("en", "therapyElectrodesLoose")).toBe("Therapy electrodes loose");
    expect(textOf("en", "ecgCable4Loose")).toBe("ECG cable (4-pole) loose");
    expect(textOf("en", "connectTherapyElectrAlarm")).toBe("Connect therapy electr.");
  });
});
