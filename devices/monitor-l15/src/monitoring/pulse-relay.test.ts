import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import type { PatientSnapshot } from "@openresus/protocol";

import { patientWith } from "../screen/patient.test-support.js";
import { PULSE_DELAY_MS, createPulseRelay } from "./pulse-relay.js";

import type { PulseRelay } from "./pulse-relay.js";

interface Rig {
  readonly clock: ReturnType<typeof createFakeClock>;
  readonly relay: PulseRelay;
  readonly pulses: number[];
  readonly setPatient: (patient: PatientSnapshot | undefined) => void;
}

function rig(): Rig {
  const clock = createFakeClock(10_000);
  const pulses: number[] = [];
  let current: PatientSnapshot | undefined = patientWith();
  const relay = createPulseRelay({
    clock,
    patient: () => current,
    onPulse: () => pulses.push(clock.now()),
  });
  return {
    clock,
    relay,
    pulses,
    setPatient: (patient): void => {
      current = patient;
    },
  };
}

describe("pulse relay", () => {
  it("L15-SPO-008 delivers a pulse 200 ms after the QRS", () => {
    const { clock, relay, pulses } = rig();
    relay.qrs(clock.now());
    clock.advanceBy(PULSE_DELAY_MS - 1);
    expect(pulses).toEqual([]);
    clock.advanceBy(1);
    expect(pulses).toEqual([10_200]);
  });

  it("L15-SPO-008 counts the delay from the QRS, not from the report of it", () => {
    const { clock, relay, pulses } = rig();
    relay.qrs(clock.now() - 150);
    clock.advanceBy(50);
    expect(pulses).toEqual([10_050]);
  });

  it("L15-SPO-008 delivers no pulse while the patient has none", () => {
    const { clock, relay, pulses, setPatient } = rig();
    setPatient(patientWith({ flags: { pulsePresent: false } }));
    relay.qrs(clock.now());
    clock.advanceBy(1000);
    expect(pulses).toEqual([]);
  });

  it("L15-SPO-008 delivers no pulse before the first patient snapshot", () => {
    const { clock, relay, pulses, setPatient } = rig();
    setPatient(undefined);
    relay.qrs(clock.now());
    clock.advanceBy(1000);
    expect(pulses).toEqual([]);
  });

  it("L15-SPO-008 cancels the waiting beats when it is disposed", () => {
    const { clock, relay, pulses } = rig();
    relay.qrs(clock.now());
    relay.dispose();
    clock.advanceBy(1000);
    expect(pulses).toEqual([]);
  });
});
