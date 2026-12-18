import { describe, expect, it } from "vitest";

import type { DeviceCommand } from "@openresus/protocol";

import { createCommandBus, MAX_BUFFERED_COMMANDS } from "./command-bus.js";
import { createRecordingLogger } from "./fixtures.test-support.js";

const AUX_ON: DeviceCommand = { type: "setAuxPower", on: true };
const AUX_OFF: DeviceCommand = { type: "setAuxPower", on: false };

function battery(levelPercent: number): DeviceCommand {
  return { type: "setBattery", well: 1, levelPercent };
}

describe("command bus", () => {
  it("gives a command to every subscriber at once", () => {
    const bus = createCommandBus(createRecordingLogger());
    const first: DeviceCommand[] = [];
    const second: DeviceCommand[] = [];
    bus.commands.subscribe((command) => {
      first.push(command);
    });
    bus.commands.subscribe((command) => {
      second.push(command);
    });
    bus.publish(AUX_ON);
    expect(first).toEqual([AUX_ON]);
    expect(second).toEqual([AUX_ON]);
  });

  it("holds the commands until the first subscriber and gives them in order", () => {
    const bus = createCommandBus(createRecordingLogger());
    bus.publish(AUX_ON);
    bus.publish(AUX_OFF);
    const received: DeviceCommand[] = [];
    bus.commands.subscribe((command) => {
      received.push(command);
    });
    bus.publish(battery(10));
    expect(received).toEqual([AUX_ON, AUX_OFF, battery(10)]);
  });

  it("gives the held commands to the first subscriber only", () => {
    const bus = createCommandBus(createRecordingLogger());
    bus.publish(AUX_ON);
    const late: DeviceCommand[] = [];
    bus.commands.subscribe(() => undefined);
    bus.commands.subscribe((command) => {
      late.push(command);
    });
    expect(late).toEqual([]);
  });

  it("stops giving commands to a listener that unsubscribed, also when called twice", () => {
    const bus = createCommandBus(createRecordingLogger());
    const received: DeviceCommand[] = [];
    const unsubscribe = bus.commands.subscribe((command) => {
      received.push(command);
    });
    bus.publish(AUX_ON);
    unsubscribe();
    unsubscribe();
    bus.publish(AUX_OFF);
    expect(received).toEqual([AUX_ON]);
  });

  it("holds at most 64 commands and drops the oldest with a warning", () => {
    const logger = createRecordingLogger();
    const bus = createCommandBus(logger);
    for (let level = 0; level <= MAX_BUFFERED_COMMANDS; level += 1) {
      bus.publish(battery(level));
    }
    const received: DeviceCommand[] = [];
    bus.commands.subscribe((command) => {
      received.push(command);
    });
    expect(MAX_BUFFERED_COMMANDS).toBe(64);
    expect(received).toHaveLength(64);
    expect(received[0]).toEqual(battery(1));
    expect(received.at(-1)).toEqual(battery(64));
    expect(logger.entries).toEqual([
      { message: "Dropped the oldest held device command", fields: { limit: 64 } },
    ]);
  });
});
