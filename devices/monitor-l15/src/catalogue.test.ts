import { describe, expect, it } from "vitest";

import { catalogues } from "@openresus/i18n";
import type { MessageTree } from "@openresus/i18n";
import { MONITOR_L15_LANGUAGES } from "@openresus/protocol";

/**
 * The message catalogue of the device (15-screen-catalogue, message states) by
 * message key, with the exact casing, punctuation and spacing of the device.
 * Two-line prompts hold a line feed between their lines. The messages of features
 * that are not in 1.0 are not listed (12-messages-and-sounds, "Message catalogue").
 */
const SPEC_MESSAGES: Readonly<Record<string, string>> = {
  titleAedMode: "AED Mode",
  titleManualMode: "Manual Mode",
  pushAnalyze: "Push ANALYZE",
  analyzingStandClear: "Analyzing now--Stand clear",
  motionDetected: "Motion detected!\nStop motion!",
  shockAdvised: "SHOCK ADVISED!",
  chargingTo: "Charging to {energy}J",
  availableEnergy: "{energy}J Available",
  standClearPushShock: "Stand clear!\nPush SHOCK button!",
  pushShock: "Push SHOCK button!",
  toCancelPushSpeedDial: "To cancel, push Speed Dial",
  energyDelivered: "Energy delivered",
  noShockAdvised: "No shock advised",
  startCpr: "Start CPR",
  disarming: "Disarming...",
  selectEnergy: "Select Biphasic Energy",
  energyValue: "{energy} J",
  connectElectrodes: "Connect electrodes",
  connectCable: "Connect cable",
  cannotCharge: "Cannot Charge",
  syncMode: "Sync Mode",
  cprRatio: "CPR: {setting} {ratio}",
  cprMetronomeTitle: "CPR Metronome",
  cprAdultNoAirway: "Adult - No Airway",
  cprAdultAirway: "Adult - Airway",
  cprYouthNoAirway: "Youth - No Airway",
  cprYouthAirway: "Youth - Airway",
  cprStopMetronome: "Stop Metronome",
  checkForPulse: "Check for pulse",
  ifNoPulsePushAnalyze: "If no pulse, push ANALYZE",
  ifNoPulseStartCpr: "If no pulse, start CPR",
  ifWitnessedPushAnalyze: "If you witnessed the arrest, push ANALYZE",
  checkPatientIfNoPulse: "Check patient. If no pulse, push ANALYZE",
  advisoryMonitoring: "Advisory Mode-Monitoring",
  enterManualMode: "Enter Manual Mode?",
  manualModeDisabled: "Manual Mode Disabled",
  accessDenied: "Access Denied",
  passcodeIncorrect: "Incorrect--Try again",
  paddlesLeadsOff: "Paddles Leads Off",
  leadOff: "{label} Leads Off",
  ecgLeadsOff: "ECG Leads Off",
  connectEcgLeads: "Connect ECG Leads",
  switchingToLeadII: "Switching Primary to Lead II",
  switchingToPaddles: "Switching Primary to Paddles",
  demand: "Demand",
  nonDemand: "Non-Demand",
  paused: "Paused",
  pacerLine: "{mode} {rate} PPM {current} mA",
  pacingStopped: "Pacing Stopped",
  pacingInProgress: "Pacing in Progress",
  spo2NoSensor: "SpO2: No Sensor Detected",
  spo2Searching: "SpO2: Searching for Pulse",
  spo2LowPerfusion: "SpO2: Low Perfusion",
  advisoryCohb: "Advisory: COHb > 10%",
  advisoryMethb: "Advisory: MetHb > 3%",
  nibpInitializing: "NIBP Initializing",
  nibpCheckCuff: "NIBP Check Cuff",
  nibpWeakPulse: "NIBP Weak Pulse",
  nibpMotion: "NIBP Motion",
  nibpTimeOut: "NIBP Time Out",
  nibpOverpressure: "NIBP Overpressure",
  nibpAirLeak: "NIBP Air Leak",
  autoNibpCancelled: "Auto NIBP Cancelled",
  co2Initializing: "CO2 Initializing",
  co2Autozero: "CO2 Autozero",
  co2LineOff: "CO2 Line Off",
  acquiringTwelveLead: "Acquiring 12-Lead",
  analyzingTwelveLead: "Analyzing 12-Lead",
  noisyTwelveLead: "Noisy data! Press 12-LEAD to accept",
  twelveLeadStopped: "12-Lead Stopped",
  twelveLeadUnavailable: "12-Lead ECG Unavailable",
  connectChestLeads: "Connect Chest Leads",
  excessiveNoiseTwelveLead: "Excessive Noise - 12-Lead Cancelled",
  batteryLow: "Battery {battery} low",
  replaceBattery: "Replace battery {battery}",
  cannotChargeBattery: "Cannot Charge Battery {battery}",
  cannotChargeBatteries: "Cannot Charge Batteries",
  selfTestPassed: "Self Test Passed",
  selfTestFailed: "Self Test Failed",
  attemptingToTransmit: "Attempting to Transmit",
  connectingTo: "Connecting to {site}",
  transmittingTo: "Transmitting to {site}",
  transmittedPercent: "{percent}% Transmitted",
  transmissionCompleted: "Transmission Completed",
  transmissionCancelled: "Transmission Cancelled",
  noSitesDefined: "No Sites Defined",
  alarmNoBreath: "Alarm Apnea {counter}",
};

const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9]*)\}/gu;

const SPEC = new Map(Object.entries(SPEC_MESSAGES));

function child(
  node: string | MessageTree | undefined,
  name: string,
): string | MessageTree | undefined {
  return typeof node === "string" || node === undefined
    ? undefined
    : Object.entries(node).find(([key]) => key === name)?.[1];
}

function groupAt(locale: string, path: readonly string[]): MessageTree {
  const root = Object.entries(catalogues).find(([tag]) => tag === locale)?.[1];
  const node = path.reduce<string | MessageTree | undefined>(child, root);
  if (typeof node === "string" || node === undefined) {
    throw new Error(`No message group ${path.join(".")} in ${locale}`);
  }
  return node;
}

function messages(locale: string): ReadonlyMap<string, string> {
  const group = groupAt(locale, ["device", "monitorL15", "msg"]);
  return new Map(
    Object.entries(group).flatMap(([key, text]) => (typeof text === "string" ? [[key, text]] : [])),
  );
}

function placeholders(text: string | undefined): readonly string[] {
  return [...(text ?? "").matchAll(PLACEHOLDER)].map((match) => match[1] ?? "").sort();
}

function leafTexts(node: string | MessageTree): readonly string[] {
  return typeof node === "string" ? [node] : Object.values(node).flatMap(leafTexts);
}

function sortedKeys(map: ReadonlyMap<string, string>): readonly string[] {
  return [...map.keys()].sort();
}

describe("MonitorL15 message catalogue", () => {
  it("L15-MSG-004 English has every catalogue message with the exact device text", () => {
    const english = messages("en");
    expect(sortedKeys(english)).toEqual(sortedKeys(SPEC));
    for (const [key, text] of SPEC) {
      expect(english.get(key), key).toBe(text);
    }
  });

  it.each(MONITOR_L15_LANGUAGES.filter((locale) => locale !== "en"))(
    "L15-MSG-004 %s has every catalogue message key with the same placeholders",
    (locale) => {
      const translated = messages(locale);
      expect(sortedKeys(translated)).toEqual(sortedKeys(SPEC));
      for (const [key, text] of SPEC) {
        expect(placeholders(translated.get(key)), key).toEqual(placeholders(text));
        expect(translated.get(key), key).not.toBe("");
      }
    },
  );

  it("L15-MSG-004 keeps the two-line prompts as two lines in every language", () => {
    for (const locale of MONITOR_L15_LANGUAGES) {
      const texts = messages(locale);
      expect(texts.get("motionDetected")?.split("\n")).toHaveLength(2);
      expect(texts.get("standClearPushShock")?.split("\n")).toHaveLength(2);
    }
  });

  it("L15-MSG-004 has the same menu, dialog and row texts in every language", () => {
    const menuKeys = (locale: string): readonly string[] =>
      Object.keys(groupAt(locale, ["device", "monitorL15", "menu"])).sort();
    for (const locale of MONITOR_L15_LANGUAGES) {
      expect(menuKeys(locale)).toEqual(menuKeys("en"));
    }
    for (const locale of MONITOR_L15_LANGUAGES) {
      const texts = leafTexts(groupAt(locale, ["device", "monitorL15", "menu"]));
      expect(texts.length).toBeGreaterThan(0);
      expect(texts.every((text) => text.length > 0)).toBe(true);
    }
  });
});
