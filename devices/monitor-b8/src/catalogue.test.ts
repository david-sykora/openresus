import { describe, expect, it } from "vitest";

import { catalogues, extractPlaceholders } from "@openresus/i18n";
import type { MessageTree } from "@openresus/i18n";
import { MonitorB8SetupProfileSchema } from "@openresus/protocol";

import { child } from "./catalogue.test-support.js";
import { MESSAGE_CATALOGUE, specOf } from "./messages/message-catalogue.js";

import type { MessageLifetime, MessagePlace } from "./messages/message-spec.js";

/** The languages of the device other than the English source (MD-15). */
const TRANSLATED_LOCALES = MonitorB8SetupProfileSchema.shape.general.shape.language.options.filter(
  (locale) => locale !== "en",
);

const SPEC_FILES = import.meta.glob<string>(
  "../../../docs/devices/monitor-b8/12-messages-and-sounds.md",
  { query: "?raw", import: "default", eager: true },
);

const SECTION_START = "## Message catalogue";
const SECTION_END = "## Tones";

/** What one message of the tables of the specification says. */
interface Expected {
  readonly key: string;
  /** The text with the spelling of the specification. */
  readonly text: string;
  /** The catalogue key below `device.monitorB8.msg.`. */
  readonly path: string;
  readonly where: readonly string[];
  readonly kind: string;
  readonly lifetime: string;
}

/** The six limit texts of the one row `nibpLimits`: the key of the message and the name in the group (OQ-1358). */
const NIBP_LIMITS: readonly (readonly [string, string])[] = [
  ["nibpSysHigh", "sysHigh"],
  ["nibpSysLow", "sysLow"],
  ["nibpDiaHigh", "diaHigh"],
  ["nibpDiaLow", "diaLow"],
  ["nibpMeanHigh", "meanHigh"],
  ["nibpMeanLow", "meanLow"],
];

/** The texts in backticks of a cell. */
function ticks(cell: string): readonly string[] {
  return [...cell.matchAll(/`([^`]*)`/gu)].map((match) => match[1] ?? "");
}

function specText(): string {
  return Object.values(SPEC_FILES).join("");
}

/** The messages one row of a table stands for: one, several keys of one cell, the six `leadOffV` or the six NIBP limits. */
function expand(cells: Readonly<Record<string, string>>): readonly Expected[] {
  const keyCell = cells["Key"] ?? "";
  const common = {
    where: (cells["Where"] ?? "").split(",").map((place) => place.trim()),
    kind: cells["Kind"] ?? "",
    lifetime: cells["Lifetime"] ?? "",
  };
  if (keyCell.startsWith("`leadOffV1`")) {
    return [1, 2, 3, 4, 5, 6].map((n) => ({
      ...common,
      key: `leadOffV${String(n)}`,
      path: `leadOffV${String(n)}`,
      text: `V${String(n)} lead off`,
    }));
  }
  const keys = ticks(keyCell);
  const texts = ticks(cells["Text"] ?? "");
  if (keys[0] === "nibpLimits") {
    return NIBP_LIMITS.map(([key, name], index) => ({
      ...common,
      key,
      path: `nibpLimits.${name}`,
      text: texts.at(index) ?? "",
    }));
  }
  expect(texts, keyCell).toHaveLength(keys.length);
  return keys.map((key, index) => ({ ...common, key, path: key, text: texts.at(index) ?? "" }));
}

/** The rows of the catalogue tables, by the names of the header of each table. */
function expectedMessages(): readonly Expected[] {
  const text = specText();
  const section = text.slice(text.indexOf(SECTION_START), text.indexOf(SECTION_END));
  let header: readonly string[] = [];
  const messages: Expected[] = [];
  for (const line of section.split("\n")) {
    const cells = line.split("|").map((cell) => cell.trim());
    if (cells[1] === "Key") {
      header = cells.slice(1, -1);
    } else if (/^`[A-Za-z0-9]+`/u.test(cells[1] ?? "")) {
      messages.push(
        ...expand(Object.fromEntries(header.map((name, index) => [name, cells[index + 1] ?? ""]))),
      );
    }
  }
  return messages;
}

const EXPECTED = expectedMessages();

function messages(locale: string): MessageTree {
  const root = Object.entries(catalogues).find(([tag]) => tag === locale)?.[1];
  const node = ["device", "monitorB8", "msg"].reduce<string | MessageTree | undefined>(child, root);
  if (typeof node === "string" || node === undefined) {
    throw new Error(`No message group device.monitorB8.msg in ${locale}`);
  }
  return node;
}

function textOf(locale: string, path: string): string | undefined {
  const node = path.split(".").reduce<string | MessageTree | undefined>(child, messages(locale));
  return typeof node === "string" ? node : undefined;
}

/** The lifetime the specification names, as the model states it. */
function lifetimeOf(text: string): MessageLifetime {
  const timed = /^timed (\d+) s$/u.exec(text);
  if (timed !== null) {
    return { type: "timed", durationMs: Number(timed[1]) * 1000 };
  }
  switch (text) {
    case "while":
      return { type: "while" };
    case "per 05":
      return { type: "alarm" };
    case "until next start":
      return { type: "untilNextStart" };
    default:
      throw new Error(`Unknown lifetime in the specification: ${text}`);
  }
}

/** The places of the column `Where` of the specification, by the name the model gives them. */
const PLACES: ReadonlyMap<string, MessagePlace> = new Map<string, MessagePlace>([
  ["alarm", "alarm"],
  ["param", "param"],
  ["wave", "wave"],
  ["12-lead", "lead12"],
]);

/** The place the model names for a column value of the specification. */
function placeOf(where: string): MessagePlace | undefined {
  return PLACES.get(where);
}

describe("MonitorB8 message catalogue", () => {
  it("B8-MSG-009 reads the tables of the specification: 64 messages, 64 distinct keys", () => {
    // 49 rows of the tables; `nibpLimits` is six messages, `leadOffV1`..`V6` six and four rows hold two keys.
    expect(EXPECTED).toHaveLength(64);
    expect(new Set(EXPECTED.map((entry) => entry.key)).size).toBe(64);
    expect(MESSAGE_CATALOGUE).toHaveLength(64);
  });

  it("B8-MSG-009 has every key of the catalogue tables in English, Czech and Ukrainian", () => {
    for (const entry of EXPECTED) {
      expect(textOf("en", entry.path), `en ${entry.key}`).toBeDefined();
      for (const locale of TRANSLATED_LOCALES) {
        expect(textOf(locale, entry.path), `${locale} ${entry.key}`).toBeDefined();
      }
    }
  });

  it("B8-MSG-008 has the exact English text, casing and abbreviations of every message", () => {
    for (const entry of EXPECTED) {
      const wanted = entry.key === "notImplemented" ? "Not\nImplemented" : entry.text;
      expect(textOf("en", entry.path), entry.key).toBe(wanted);
    }
    expect(textOf("en", "leadsOff")).toBe("Leads off");
    expect(textOf("en", "spo2ProbeOff")).toBe("SpO2 probe off");
    expect(textOf("en", "rrCo2High")).toBe("RR (CO2) High");
    expect(textOf("en", "nibpLongMeasTime")).toBe("Long meas. time");
    expect(textOf("en", "leadOffRa")).toBe("RA lead off");
    expect(textOf("en", "nibpLimits.meanLow")).toBe("NIBP Mean low");
  });

  it("B8-MSG-003 B8-OPT-001 keeps the explicit line break of the notice in every language", () => {
    expect(textOf("en", "notImplemented")).toBe("Not\nImplemented");
    for (const locale of TRANSLATED_LOCALES) {
      expect(textOf(locale, "notImplemented"), locale).toContain("\n");
    }
    expect(textOf("en", "leadsOff")).not.toContain("\n");
  });

  it("B8-MSG-008 has no angle-bracket placeholder left, and the placeholders of every language equal the English ones", () => {
    for (const entry of EXPECTED) {
      const english = textOf("en", entry.path) ?? "";
      expect(english, entry.key).not.toMatch(/<[A-Za-z]+>/u);
      for (const locale of TRANSLATED_LOCALES) {
        expect(
          extractPlaceholders(textOf(locale, entry.path) ?? ""),
          `${locale} ${entry.key}`,
        ).toEqual(extractPlaceholders(english));
      }
    }
  });

  it("B8-MSG-009 keeps the translated texts trimmed and not empty, and starting like the English text (letter or digit)", () => {
    for (const locale of TRANSLATED_LOCALES) {
      for (const entry of EXPECTED) {
        const translated = textOf(locale, entry.path) ?? "";
        expect(translated.trim(), `${locale} ${entry.key}`).toBe(translated);
        expect(translated, `${locale} ${entry.key}`).toMatch(/^[\p{Lu}\d]/u);
      }
    }
  });

  it("B8-MSG-013 gives the code table the places, kind and lifetime of every row of the specification", () => {
    for (const entry of EXPECTED) {
      const spec = specOf(entry.key);
      expect(spec, entry.key).toBeDefined();
      expect(spec?.places, entry.key).toEqual(entry.where.map(placeOf));
      expect(spec?.kind, entry.key).toBe(entry.kind);
      expect(spec?.lifetime, entry.key).toEqual(lifetimeOf(entry.lifetime));
      expect(spec?.textKey, entry.key).toBe(`device.monitorB8.msg.${entry.path}`);
    }
  });

  it("B8-MSG-015 has the lead-off texts with the AHA electrode names, V1 to V6 included", () => {
    for (const [key, text] of [
      ["leadOffRa", "RA lead off"],
      ["leadOffLa", "LA lead off"],
      ["leadOffLl", "LL lead off"],
      ["leadOffRl", "RL lead off"],
      ["leadOffV", "V lead off"],
      ["leadOffV1", "V1 lead off"],
      ["leadOffV6", "V6 lead off"],
    ] as const) {
      expect(textOf("en", key), key).toBe(text);
    }
  });

  it("B8-MSG-016 has the NIBP failure texts of the window and of the alarm area for every failure kind", () => {
    expect(textOf("en", "nibpWeakPulsation")).toBe("Weak pulsation");
    expect(textOf("en", "nibpArtifacts")).toBe("Artifacts");
    expect(textOf("en", "nibpLongMeasTime")).toBe("Long meas. time");
    expect(textOf("en", "nibpCuffOverpress")).toBe("Cuff overpressure");
    expect(textOf("en", "nibpAirLeakage")).toBe("Air leakage");
    expect(textOf("en", "checkNibp")).toBe("Check NIBP");
    expect(textOf("en", "nibpCuffOcclusion")).toBe("NIBP cuff occlusion");
    expect(textOf("en", "nibpAirLeakageAlarm")).toBe("NIBP air leakage");
  });

  it("B8-MSG-005 gives the lifetimes of the specification: while, timed 3 s, 10 s and 20 s, per 05, until next start", () => {
    expect(specOf("notImplemented")?.lifetime).toEqual({ type: "timed", durationMs: 3000 });
    expect(specOf("leadChanged")?.lifetime).toEqual({ type: "timed", durationMs: 10_000 });
    expect(specOf("co2Calibrating")?.lifetime).toEqual({ type: "timed", durationMs: 20_000 });
    expect(specOf("probeOff")?.lifetime).toEqual({ type: "while" });
    expect(specOf("tachy")?.lifetime).toEqual({ type: "alarm" });
    expect(specOf("nibpAirLeakage")?.lifetime).toEqual({ type: "untilNextStart" });
  });

  it("B8-MSG-006 lists a message of two places in both: checkSampleLine is in the alarm area and in the parameter window", () => {
    expect(specOf("checkSampleLine")?.places).toEqual(["alarm", "param"]);
    expect(specOf("leadsOff")?.places).toEqual(["alarm"]);
    expect(specOf("leadsOffWave")?.places).toEqual(["wave"]);
  });
});
