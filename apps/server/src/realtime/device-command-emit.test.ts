import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { DeviceInstanceIdSchema, SessionIdSchema } from "@openresus/protocol";
import type * as Protocol from "@openresus/protocol";
import type { DeviceCommand, DeviceInstanceId } from "@openresus/protocol";

import {
  acceptsDeviceCommand,
  emitDeviceCommandToDevices,
  emitDeviceCommandToInstance,
  emitDeviceCommandToOtherDevices,
  emitDeviceCommandToSocket,
} from "./device-command-emit.js";
import { TEST_DEVICE_ID } from "./fixtures.test-support.js";

import type { CommandEmitContext } from "./device-command-emit.js";
import type { SkippedCommandLog } from "./gateway-context.js";

/** A second model that knows `setBattery` and nothing else (a stand-in until a real one exists). */
const FAKE_MODEL = "fake-three-slot";

vi.mock("@openresus/protocol", async (importOriginal) => {
  const actual = await importOriginal<typeof Protocol>();
  const batteryOnly = z.strictObject({
    type: z.literal("setBattery"),
    well: z.number(),
    levelPercent: z.union([z.number(), z.literal("absent")]),
  });
  return {
    ...actual,
    deviceCommandSchemaOf: (deviceId: string): unknown =>
      deviceId === "fake-three-slot" ? batteryOnly : actual.deviceCommandSchemaOf(deviceId),
  };
});

const SESSION = SessionIdSchema.parse("123e4567-e89b-42d3-a456-426614174000");
const L15_ONE = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174001");
const L15_TWO = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174002");
const FAKE_ONE = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174003");
const REMOVED = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174004");

const OVERRIDE: DeviceCommand = { type: "setNextAnalysisOverride", decision: "shock" };
const BATTERY: DeviceCommand = { type: "setBattery", well: 1, levelPercent: 40 };

/** A device of the session as the emitters read it. */
interface CommandRecord {
  readonly deviceInstanceId: DeviceInstanceId;
  readonly deviceId: string;
  readonly removedAt: string | null;
}

interface Sent {
  readonly room: string;
  readonly command: unknown;
}

interface Rig {
  readonly context: CommandEmitContext;
  readonly sent: Sent[];
  readonly skipped: SkippedCommandLog[];
}

function rig(): Rig {
  const sent: Sent[] = [];
  const skipped: SkippedCommandLog[] = [];
  const device = (
    deviceInstanceId: DeviceInstanceId,
    deviceId: string,
    removedAt: string | null,
  ): CommandRecord => ({ deviceInstanceId, deviceId, removedAt });
  const devices = [
    device(L15_ONE, TEST_DEVICE_ID, null),
    device(FAKE_ONE, FAKE_MODEL, null),
    device(L15_TWO, TEST_DEVICE_ID, null),
    device(REMOVED, TEST_DEVICE_ID, "2026-10-17T10:00:00.000Z"),
  ];
  const context: CommandEmitContext = {
    nsp: {
      to: (room) => ({
        emit: (_event, command): void => {
          sent.push({ room, command });
        },
      }),
    },
    storage: { sessionDevices: { listBySession: () => devices } },
    logger: {
      debug: (log): void => {
        skipped.push(log);
      },
    },
  };
  return { context, sent, skipped };
}

function roomOf(instanceId: string): string {
  return `session:${SESSION}:device:${instanceId}`;
}

describe("acceptsDeviceCommand", () => {
  it("accepts a command that the schema of the model accepts", () => {
    expect(acceptsDeviceCommand(TEST_DEVICE_ID, OVERRIDE)).toBe(true);
    expect(acceptsDeviceCommand(FAKE_MODEL, BATTERY)).toBe(true);
  });

  it("rejects a command that the schema of the model lacks, and any command of an unknown model", () => {
    expect(acceptsDeviceCommand(FAKE_MODEL, OVERRIDE)).toBe(false);
    expect(acceptsDeviceCommand("monitor-x9", BATTERY)).toBe(false);
  });
});

describe("emitDeviceCommandToDevices", () => {
  it("sends setNextAnalysisOverride only to the devices whose model accepts it", () => {
    const { context, sent } = rig();
    emitDeviceCommandToDevices(context, SESSION, OVERRIDE);
    expect(sent).toEqual([
      { room: roomOf(L15_ONE), command: OVERRIDE },
      { room: roomOf(L15_TWO), command: OVERRIDE },
    ]);
  });

  it("logs the skipped device at debug level, without the payload", () => {
    const { context, skipped } = rig();
    emitDeviceCommandToDevices(context, SESSION, OVERRIDE);
    expect(skipped).toEqual([
      {
        event: "device:command",
        commandType: "setNextAnalysisOverride",
        deviceId: FAKE_MODEL,
        deviceInstanceId: FAKE_ONE,
      },
    ]);
  });

  it("sends a command that every model accepts to every device that was not removed", () => {
    const { context, sent, skipped } = rig();
    emitDeviceCommandToDevices(context, SESSION, BATTERY);
    expect(sent.map((item) => item.room)).toEqual([
      roomOf(L15_ONE),
      roomOf(FAKE_ONE),
      roomOf(L15_TWO),
    ]);
    expect(skipped).toEqual([]);
  });
});

describe("emitDeviceCommandToOtherDevices", () => {
  it("leaves out the named instance and the devices whose model lacks the command", () => {
    const { context, sent, skipped } = rig();
    emitDeviceCommandToOtherDevices(context, SESSION, L15_ONE, OVERRIDE);
    expect(sent).toEqual([{ room: roomOf(L15_TWO), command: OVERRIDE }]);
    expect(skipped.map((log) => log.deviceInstanceId)).toEqual([FAKE_ONE]);
  });
});

describe("emitDeviceCommandToInstance", () => {
  it("sends to the named instance when its model accepts the command", () => {
    const { context, sent } = rig();
    emitDeviceCommandToInstance(context, SESSION, FAKE_ONE, BATTERY);
    expect(sent).toEqual([{ room: roomOf(FAKE_ONE), command: BATTERY }]);
  });

  it("skips the named instance when its model lacks the command", () => {
    const { context, sent, skipped } = rig();
    emitDeviceCommandToInstance(context, SESSION, FAKE_ONE, OVERRIDE);
    expect(sent).toEqual([]);
    expect(skipped).toHaveLength(1);
  });

  it("sends nothing to an instance that is unknown or was removed", () => {
    const { context, sent, skipped } = rig();
    emitDeviceCommandToInstance(context, SESSION, REMOVED, BATTERY);
    emitDeviceCommandToInstance(
      context,
      SESSION,
      DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174099"),
      BATTERY,
    );
    expect(sent).toEqual([]);
    expect(skipped).toEqual([]);
  });
});

describe("emitDeviceCommandToSocket", () => {
  it("replays only the commands that the model of the joined device accepts", () => {
    const { context, skipped } = rig();
    const emitted: unknown[] = [];
    const socket = {
      emit: (_event: "device:command", command: DeviceCommand): void => {
        emitted.push(command);
      },
    };
    const target = { deviceId: FAKE_MODEL, deviceInstanceId: FAKE_ONE };
    emitDeviceCommandToSocket(context, socket, target, BATTERY);
    emitDeviceCommandToSocket(context, socket, target, OVERRIDE);
    expect(emitted).toEqual([BATTERY]);
    expect(skipped.map((log) => log.commandType)).toEqual(["setNextAnalysisOverride"]);
  });
});
