import { RhythmIdSchema } from "@openresus/protocol";

import type { InstructorConnection } from "./instructor-connection.js";

/** Heart rate of the sinus rhythm the journeys set. */
export const SINUS_RATE_BPM = 80;

/**
 * Time after the instructor attached the sensors and set the rhythm until HR,
 * SpO2, EtCO2, the respiratory rate and the capnogram show, in page
 * milliseconds. The CO2 monitor initialises for 18 s after the line is
 * attached (L15-CO2-001) and then needs a first breath; the rate reads 0 until
 * two breaths define it (L15-CO2-002), which takes about 25 s after the attach.
 * The oximeter is ready 20 s after power on (L15-SPO-001).
 */
export const VALUES_SETTLE_MS = 28_000;

/** Attaches the ECG cable (5 wire, no electrode off), the SpO2 probe and the CO2 line, and sets sinus 80. */
export async function startMonitoring(instructor: InstructorConnection): Promise<void> {
  await instructor.command({
    type: "setRhythm",
    rhythmId: RhythmIdSchema.parse("sinus"),
    rateBpm: SINUS_RATE_BPM,
  });
  await instructor.command({
    type: "setAttachment",
    attachment: "ecgLeads",
    value: { set: "limb5", off: [] },
  });
  await instructor.command({ type: "setAttachment", attachment: "spo2Probe", value: true });
  await instructor.command({ type: "setAttachment", attachment: "co2Line", value: true });
}
