import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { EventLogEntrySchema, SessionDeviceSchema } from "@openresus/protocol";
import type { SessionDevice } from "@openresus/protocol";
import { foldTimeline } from "@openresus/timeline";
import type { TimelineItem } from "@openresus/timeline";

import { formatEntry } from "./entry-formatters.js";

import type { FormatContext } from "./formatter-support.js";

const AT = 66_000;
const FIRST = "323e4567-e89b-42d3-a456-426614174055";
const SECOND = "323e4567-e89b-42d3-a456-4266141740aa";

function deviceOf(
  deviceInstanceId: string,
  deviceId: SessionDevice["deviceId"],
  label: string | null,
): SessionDevice {
  return SessionDeviceSchema.parse({
    deviceInstanceId,
    deviceId,
    connected: true,
    label,
    setupProfileId: null,
  });
}

function contextOf(locale: "en" | "cs", devices: readonly SessionDevice[]): FormatContext {
  return {
    t: createTranslator({ locale, catalogues }).t,
    locale,
    startedAtMs: 0,
    devices,
    modelNameOf: (deviceId) => (deviceId === "monitor-c3" ? "MonitorC3" : "MonitorL15"),
  };
}

function transmittedBy(
  deviceInstanceId: string,
  reportKind: string,
  site = "Cardiac centre",
): TimelineItem {
  const entry = EventLogEntrySchema.parse({
    seq: 1,
    type: "reportTransmitted",
    payload: { reportKind, site, at: AT },
    sessionTimeMs: AT,
    source: "device",
    deviceInstanceId,
  });
  const [item] = foldTimeline([entry]);
  if (item === undefined) {
    throw new Error("The entry is not an item of the timeline");
  }
  return item;
}

describe("the run-record text of reportTransmitted", () => {
  const devices = [deviceOf(FIRST, "monitor-l15", null)];

  it("names the 12-lead ECG, the device and the site in Czech", () => {
    expect(formatEntry(contextOf("cs", devices), transmittedBy(FIRST, "twelveLead"))).toBe(
      "12svodové EKG odesláno: MonitorL15 → Cardiac centre",
    );
  });

  it("names the Event Summary, the device and the site in Czech", () => {
    expect(formatEntry(contextOf("cs", devices), transmittedBy(FIRST, "eventSummary"))).toBe(
      "Souhrn událostí odeslán: MonitorL15 → Cardiac centre",
    );
  });

  it.each(["vitalSigns", "snapshot", "continuous"])(
    "uses the general text for the report kind %s",
    (kind) => {
      expect(formatEntry(contextOf("cs", devices), transmittedBy(FIRST, kind))).toBe(
        "Zpráva odeslána: MonitorL15 → Cardiac centre",
      );
    },
  );

  it("has the English equivalents", () => {
    const context = contextOf("en", devices);
    expect(formatEntry(context, transmittedBy(FIRST, "twelveLead"))).toBe(
      "12-lead ECG sent: MonitorL15 → Cardiac centre",
    );
    expect(formatEntry(context, transmittedBy(FIRST, "eventSummary"))).toBe(
      "Event Summary sent: MonitorL15 → Cardiac centre",
    );
    expect(formatEntry(context, transmittedBy(FIRST, "snapshot"))).toBe(
      "Report sent: MonitorL15 → Cardiac centre",
    );
  });

  it("shows the label of the device when it has one", () => {
    const labelled = [deviceOf(FIRST, "monitor-c3", "Sál 2")];
    expect(formatEntry(contextOf("cs", labelled), transmittedBy(FIRST, "twelveLead"))).toBe(
      "12svodové EKG odesláno: Sál 2 → Cardiac centre",
    );
  });

  it("adds the instance suffix when two devices share the name", () => {
    const both = [deviceOf(FIRST, "monitor-l15", null), deviceOf(SECOND, "monitor-l15", null)];
    expect(formatEntry(contextOf("cs", both), transmittedBy(FIRST, "twelveLead"))).toBe(
      "12svodové EKG odesláno: MonitorL15 4055 → Cardiac centre",
    );
    expect(formatEntry(contextOf("cs", both), transmittedBy(SECOND, "twelveLead"))).toBe(
      "12svodové EKG odesláno: MonitorL15 40aa → Cardiac centre",
    );
  });

  it("names the device with the generic word when the session does not know it (a removed device, a reload)", () => {
    expect(formatEntry(contextOf("en", []), transmittedBy(FIRST, "twelveLead"))).toBe(
      "12-lead ECG sent: device → Cardiac centre",
    );
  });
});
