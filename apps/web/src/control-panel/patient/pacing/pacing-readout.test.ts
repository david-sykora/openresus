import { describe, expect, it } from "vitest";

import { SessionStateSchema } from "@openresus/protocol";
import type { SessionDevice } from "@openresus/protocol";

import {
  TEST_DEVICE_INSTANCE_ID,
  sessionStateWire,
} from "../../../session/fixtures.test-support.js";
import { anyDevicePaces, captureState, connectedRows, pacingRows } from "./pacing-readout.js";
import { SECOND_DEVICE_ID, c3StatusWire, deviceWire, statusWire } from "./pacing.test-support.js";

function devicesOf(
  ...wires: readonly Readonly<Record<string, unknown>>[]
): readonly SessionDevice[] {
  return SessionStateSchema.parse(sessionStateWire({ devices: [...wires] })).devices;
}

const NAMES = new Map([
  [TEST_DEVICE_INSTANCE_ID, "MonitorL15 0002"],
  [SECOND_DEVICE_ID, "MonitorL15 0003"],
]);

describe("pacing readout model", () => {
  it("PS-01 has a row only for a device whose pacer is on, in session order", () => {
    const devices = devicesOf(deviceWire(TEST_DEVICE_INSTANCE_ID), deviceWire(SECOND_DEVICE_ID));
    const rows = pacingRows(
      devices,
      [
        statusWire(SECOND_DEVICE_ID, { rateBpm: 90, currentMa: 40 }),
        statusWire(TEST_DEVICE_INSTANCE_ID, { on: false }),
      ],
      NAMES,
    );

    expect(rows.map((row) => row.name)).toEqual(["MonitorL15 0003"]);
    expect(rows[0]?.pacer.rateBpm).toBe(90);
  });

  it("PS-01 has no row for a device without a pacer in its status, without a status or outside the session", () => {
    const devices = devicesOf(deviceWire(TEST_DEVICE_INSTANCE_ID));

    expect(pacingRows(devices, [statusWire(TEST_DEVICE_INSTANCE_ID, undefined)], NAMES)).toEqual(
      [],
    );
    expect(pacingRows(devices, [], NAMES)).toEqual([]);
    expect(pacingRows([], [statusWire(SECOND_DEVICE_ID, {})], NAMES)).toEqual([]);
  });

  it("PS-01 counts a pacer at 0 mA and a paused pacer as pacing", () => {
    const devices = devicesOf(deviceWire(TEST_DEVICE_INSTANCE_ID));

    expect(
      pacingRows(
        devices,
        [statusWire(TEST_DEVICE_INSTANCE_ID, { currentMa: 0, paused: true })],
        NAMES,
      ),
    ).toHaveLength(1);
  });

  it("PS-01 keeps the row of a disconnected device but leaves it out of the pacing rows", () => {
    const devices = devicesOf(
      deviceWire(TEST_DEVICE_INSTANCE_ID, false),
      deviceWire(SECOND_DEVICE_ID),
    );
    const statuses = [statusWire(TEST_DEVICE_INSTANCE_ID, {}), statusWire(SECOND_DEVICE_ID, {})];
    const rows = pacingRows(devices, statuses, NAMES);

    expect(rows.map((row) => row.connected)).toEqual([false, true]);
    expect(connectedRows(rows).map((row) => row.name)).toEqual(["MonitorL15 0003"]);
  });

  it("PS-03 anyDevicePaces is true only for a connected device with the pacer on", () => {
    const connected = devicesOf(deviceWire(TEST_DEVICE_INSTANCE_ID));
    const disconnected = devicesOf(deviceWire(TEST_DEVICE_INSTANCE_ID, false));

    expect(anyDevicePaces(connected, [statusWire(TEST_DEVICE_INSTANCE_ID, {})])).toBe(true);
    expect(anyDevicePaces(connected, [statusWire(TEST_DEVICE_INSTANCE_ID, { on: false })])).toBe(
      false,
    );
    expect(anyDevicePaces(connected, [])).toBe(false);
    expect(anyDevicePaces(disconnected, [statusWire(TEST_DEVICE_INSTANCE_ID, {})])).toBe(false);
  });

  it("PS-01 reads electrical capture as pacingCaptured without a pulse, mechanical with one", () => {
    expect(captureState({ pacingCaptured: true, pulsePresent: false })).toBe("electrical");
    expect(captureState({ pacingCaptured: true, pulsePresent: true })).toBe("mechanical");
  });

  it("PS-01 reads no capture without pacingCaptured, whatever the pulse, and before the first snapshot", () => {
    expect(captureState({ pacingCaptured: false, pulsePresent: true })).toBe("none");
    expect(captureState({ pacingCaptured: false, pulsePresent: false })).toBe("none");
    expect(captureState(undefined)).toBe("none");
  });

  it("reads the pacer from the status view: demand is a boolean and the wire mode is gone", () => {
    const devices = devicesOf(deviceWire(TEST_DEVICE_INSTANCE_ID));
    const demand = pacingRows(
      devices,
      [statusWire(TEST_DEVICE_INSTANCE_ID, { mode: "demand" })],
      NAMES,
    );
    const fixed = pacingRows(
      devices,
      [statusWire(TEST_DEVICE_INSTANCE_ID, { mode: "nonDemand" })],
      NAMES,
    );

    expect(demand[0]?.pacer).toEqual({
      on: true,
      rateBpm: 70,
      currentMa: 80,
      demand: true,
      paused: false,
    });
    expect(fixed[0]?.pacer.demand).toBe(false);
  });
});

describe("pacing readout model of MonitorC3", () => {
  it("CC-07 reads OVERDRIVE and the stopped pause of a MonitorC3 into the row", () => {
    const devices = devicesOf({ ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: "monitor-c3" });
    const rows = pacingRows(
      devices,
      [
        c3StatusWire(TEST_DEVICE_INSTANCE_ID, {
          mode: "demand",
          overdrive: true,
          paused: true,
          pauseKind: "stopped",
          rateBpm: 300,
          currentMa: 150,
        }),
      ],
      NAMES,
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]?.pacer).toMatchObject({
      overdrive: true,
      demand: true,
      paused: true,
      pauseKind: "stopped",
      rateBpm: 300,
      currentMa: 150,
    });
    expect(anyDevicePaces(devices, [c3StatusWire(TEST_DEVICE_INSTANCE_ID)])).toBe(true);
  });

  it("CC-07 gives no row for a MonitorC3 whose pacer is off or that has no status", () => {
    const devices = devicesOf({ ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: "monitor-c3" });

    expect(
      pacingRows(devices, [c3StatusWire(TEST_DEVICE_INSTANCE_ID, { on: false })], NAMES),
    ).toEqual([]);
    expect(pacingRows(devices, [], NAMES)).toEqual([]);
  });
});
