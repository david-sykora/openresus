import { describe, expect, it } from "vitest";
import { z } from "zod";

import { powerOn, send, snapshotOf, startMachine } from "./harness.test-support.js";

const REGIONS = [
  "power",
  "therapy",
  "pacer",
  "metronome",
  "ecg",
  "spo2",
  "nibp",
  "co2",
  "ip",
  "temp",
  "trends",
  "messages",
  "ui",
  "display",
  "acquisition",
  "printer",
  "events",
  "transmission",
  "wireless",
  "alarms",
] as const;

const PLACEHOLDERS = [
  "ip",
  "temp",
  "trends",
  "acquisition",
  "printer",
  "events",
  "transmission",
  "wireless",
] as const;

const ValueSchema = z.record(z.string(), z.unknown());

function regionValues(): Readonly<Record<string, unknown>> {
  const harness = startMachine();
  powerOn(harness);
  const top = ValueSchema.parse(snapshotOf(harness).value);
  return ValueSchema.parse(Object.entries(top).find(([name]) => name === "on")?.[1]);
}

describe("machine structure", () => {
  it("has every region of 13-statechart under the on state", () => {
    expect(Object.keys(regionValues()).sort()).toEqual([...REGIONS].sort());
  });

  it("gives every placeholder region of a feature that is not in 1.0 a single idle state", () => {
    const values = regionValues();
    for (const region of PLACEHOLDERS) {
      expect(Object.entries(values).find(([name]) => name === region)?.[1], region).toBe("idle");
    }
  });

  it("TH001 starts the therapy region in the Manual mode, in manual.idle", () => {
    const valueOf = (name: string): unknown =>
      Object.entries(regionValues()).find(([key]) => key === name)?.[1];
    expect(valueOf("therapy")).toEqual({ manual: "idle" });
  });

  it("PC01 starts the pacer region off", () => {
    const valueOf = (name: string): unknown =>
      Object.entries(regionValues()).find(([key]) => key === name)?.[1];
    expect(valueOf("pacer")).toBe("off");
  });

  it("has the module self-test and the interval in the nibp region", () => {
    const harness = startMachine();
    powerOn(harness);
    expect(snapshotOf(harness).value).toMatchObject({
      on: { nibp: { module: "initializing", interval: "off" } },
    });
  });

  it("starts the metronome region off", () => {
    const valueOf = (name: string): unknown =>
      Object.entries(regionValues()).find(([key]) => key === name)?.[1];
    expect(valueOf("metronome")).toBe("off");
  });

  it("has the monitoring regions ecg, spo2 and co2", () => {
    const values = regionValues();
    const valueOf = (name: string): unknown =>
      Object.entries(values).find(([key]) => key === name)?.[1];
    expect(valueOf("ecg")).toEqual({ signal: "ok", hr: "ecg" });
    expect(valueOf("spo2")).toEqual({ status: "warmup", view: "spo2", advisory: "none" });
    expect(valueOf("co2")).toBe("noLine");
  });

  it("AL03 keeps the alarms region as a deferred placeholder that raises nothing", () => {
    const values = regionValues();
    expect(Object.entries(values).find(([name]) => name === "alarms")?.[1]).toBe("off");
    const harness = startMachine();
    powerOn(harness);
    harness.tones.length = 0;
    harness.clock.advanceBy(60_000);
    expect(harness.tones).toEqual([]);
  });

  it("has the top-level states off, booting and on", () => {
    const harness = startMachine();
    expect(snapshotOf(harness).value).toBe("off");
    send(harness, { type: "press.on" });
    expect(snapshotOf(harness).matches("booting")).toBe(true);
    harness.clock.advanceBy(8000);
    expect(snapshotOf(harness).matches("on")).toBe(true);
  });
});
