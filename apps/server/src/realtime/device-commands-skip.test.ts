import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

import type * as Protocol from "@openresus/protocol";

import { commandsOf, setupDeviceRoom } from "./device-command-fixtures.test-support.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

// A device model that accepts every command of MonitorL15 except the override of the next decision.
vi.mock("@openresus/protocol", async (importOriginal) => {
  const actual = await importOriginal<typeof Protocol>();
  const everythingButOverride = z.custom(
    (value) =>
      actual.AnyDeviceCommandSchema.safeParse(value).success &&
      !(typeof value === "object" && value !== null && "decision" in value),
  );
  return { ...actual, deviceCommandSchemaOf: (): z.ZodType => everythingButOverride };
});

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

describe("device commands that the model does not accept", () => {
  it("skips every device of a model that lacks the override, without an error for the instructor", async () => {
    const { first, second, instructor } = await setupDeviceRoom(OPEN);
    const ack = await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "shock",
    });
    expect(ack).toEqual({ ok: true });
    await first.roundTrip();
    await second.roundTrip();
    expect(commandsOf(first)).toEqual([]);
    expect(commandsOf(second)).toEqual([]);
  });

  it("still keeps the override for the session and tells everybody", async () => {
    const { instructor } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });
    await instructor.roundTrip();
    expect(instructor.payloads("session:state").at(-1)).toMatchObject({
      nextAnalysisOverride: "noShock",
    });
  });

  it("still sends the commands that the model accepts to the named instance", async () => {
    const { first, second, instructor, firstId } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setAuxPower",
      deviceInstanceId: firstId,
      on: true,
    });
    expect(await first.next("device:command")).toEqual({ type: "setAuxPower", on: true });
    await second.roundTrip();
    expect(commandsOf(second)).toEqual([]);
  });

  it("leaves the override out of the replay to a device that joins", async () => {
    const { harness, session, instructor } = await setupDeviceRoom(OPEN);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "shock",
    });
    const late = await harness.joinDevice(session);
    await late.roundTrip();
    expect(commandsOf(late)).toEqual([]);
  });
});
