import { describe, expect, it } from "vitest";

import { createRecordingAudioService } from "@openresus/device-sdk";
import type { AnyDeviceDefinition, DeviceContext } from "@openresus/device-sdk";
import { ClientIdSchema, SessionTimeMsSchema } from "@openresus/protocol";
import type { ClientId, DeviceAction, DeviceCommand, EventLogEntry } from "@openresus/protocol";

import { findDeviceDefinition } from "../devices/registry.js";
import { createHarness, flush, joinHarness } from "../session/client-harness.test-support.js";
import {
  TEST_CLIENT_ID,
  TEST_DEVICE_INSTANCE_ID,
  snapshotWire,
} from "../session/fixtures.test-support.js";
import { createDeviceContext } from "./device-context.js";
import { DeviceHostError } from "./device-host-error.js";
import { createTestDevice } from "./device.test-support.js";

import type { ClientHarness } from "../session/client-harness.test-support.js";

const OTHER_CLIENT_ID = ClientIdSchema.parse("423e4567-e89b-42d3-a456-426614174009");
const AT = SessionTimeMsSchema.parse(61_000);

const ACTION: DeviceAction = { type: "powerChanged", on: true, at: AT };
const EVENT: EventLogEntry = {
  seq: 1,
  sessionTimeMs: AT,
  source: "device",
  type: "powerChanged",
  payload: { on: true, at: AT },
};

interface JoinedContext {
  readonly harness: ClientHarness;
  readonly context: DeviceContext<unknown>;
}

async function joinedContext(
  definition: AnyDeviceDefinition,
  clientId: ClientId = TEST_CLIENT_ID,
): Promise<JoinedContext> {
  const harness = createHarness();
  await joinHarness(harness);
  const audio = createRecordingAudioService(harness.clock);
  return {
    harness,
    context: createDeviceContext({ definition, client: harness.client, audio, clientId }),
  };
}

describe("device context", () => {
  it("gives the device the session clock and the audio service", async () => {
    const { harness, context } = await joinedContext(createTestDevice().definition);
    expect(context.clock).toBe(harness.client.clock);
    expect(context.clock.now()).toBe(harness.clock.now() + harness.server.offsetMs);
    expect(context.audio.isUnlocked).toBe(false);
  });

  it("OQ-206 gives the device its factory setup profile and the language of the profile", async () => {
    const english = await joinedContext(createTestDevice().definition);
    expect(english.context.setup).toEqual({ language: "en" });
    expect(english.context.setupProfileId).toBe("factory");
    expect(english.context.i18n.locale).toBe("en");
    const czech = await joinedContext(createTestDevice({ factoryLanguage: "cs" }).definition);
    expect(czech.context.i18n.locale).toBe("cs");
    expect(czech.context.i18n.t("common.app.tagline")).toBe("Simulátor pro výcvik resuscitace");
  });

  it("OQ-2601 a profile without a language field takes the language of the participant's UI, one with a language keeps its own", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const audio = createRecordingAudioService(harness.clock);
    const monitorG1 = findDeviceDefinition("monitor-g1");
    expect(monitorG1).toBeDefined();
    if (monitorG1 === undefined) {
      return;
    }
    const open = (definition: AnyDeviceDefinition, uiLocale: string): DeviceContext<unknown> =>
      createDeviceContext({
        definition,
        client: harness.client,
        audio,
        clientId: TEST_CLIENT_ID,
        uiLocale,
      });
    expect(open(monitorG1, "uk").i18n.locale).toBe("uk");
    expect(open(monitorG1, "cs").i18n.locale).toBe("cs");
    expect(open(monitorG1, "de").i18n.locale).toBe("en");
    // The test device has a language field, so the language of the UI does not matter.
    expect(open(createTestDevice().definition, "uk").i18n.locale).toBe("en");
    expect(open(createTestDevice({ factoryLanguage: "cs" }).definition, "uk").i18n.locale).toBe(
      "cs",
    );
  });

  it("OQ-276 runs the setup profile that the page asks for", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const audio = createRecordingAudioService(harness.clock);
    const context = createDeviceContext({
      definition: createTestDevice().definition,
      client: harness.client,
      audio,
      clientId: TEST_CLIENT_ID,
      profileId: "czech",
    });
    expect(context.setup).toEqual({ language: "cs" });
    expect(context.setupProfileId).toBe("czech");
    expect(context.i18n.locale).toBe("cs");
  });

  it("OQ-276 refuses a setup profile the device does not have", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const audio = createRecordingAudioService(harness.clock);
    expect(() =>
      createDeviceContext({
        definition: createTestDevice().definition,
        client: harness.client,
        audio,
        clientId: TEST_CLIENT_ID,
        profileId: "missing",
      }),
    ).toThrow(expect.objectContaining({ code: "UNKNOWN_SETUP_PROFILE" }));
  });

  it("gives the device the identity the server gave it at the join", async () => {
    const { context } = await joinedContext(createTestDevice().definition);
    expect(context.deviceInstanceId).toBe(TEST_DEVICE_INSTANCE_ID);
  });

  it("OQ-206 seeds the random source from the session and the client", async () => {
    const { definition } = createTestDevice();
    const draw = async (clientId: ClientId): Promise<readonly number[]> => {
      const { context } = await joinedContext(definition, clientId);
      return [context.rng.next(), context.rng.next(), context.rng.next()];
    };
    const first = await draw(TEST_CLIENT_ID);
    expect(await draw(TEST_CLIENT_ID)).toEqual(first);
    expect(await draw(OTHER_CLIENT_ID)).not.toEqual(first);
  });

  it("exposes the patient snapshot of the client", async () => {
    const { harness, context } = await joinedContext(createTestDevice().definition);
    expect(context.patient()?.seq).toBe(0);
    harness.socket.receive("patient:snapshot", snapshotWire(3));
    expect(context.patient()?.seq).toBe(3);
  });

  it("gives the device the commands of the server, held ones first", async () => {
    const { harness, context } = await joinedContext(createTestDevice().definition);
    harness.socket.receive("device:command", { type: "setAuxPower", on: true });
    const received: DeviceCommand[] = [];
    const unsubscribe = context.commands.subscribe((command) => {
      received.push(command);
    });
    harness.socket.receive("device:command", { type: "setTherapyCable", connected: false });
    unsubscribe();
    harness.socket.receive("device:command", { type: "setAuxPower", on: false });
    expect(received).toEqual([
      { type: "setAuxPower", on: true },
      { type: "setTherapyCable", connected: false },
    ]);
  });

  it("sends actions, event log entries and the status through the client", async () => {
    const { harness, context } = await joinedContext(createTestDevice().definition);
    harness.socket.respondTo("device:action", () => ({ ok: true }));
    context.sendAction(ACTION);
    context.logEvent(EVENT);
    context.reportStatus({ powered: true, setupProfileId: "factory" });
    await flush();
    expect(harness.socket.sentOf("device:action").map((message) => message.payload)).toEqual([
      ACTION,
    ]);
    expect(harness.socket.sentOf("device:event").map((message) => message.payload)).toEqual([
      EVENT,
    ]);
    expect(harness.socket.sentOf("device:status").map((message) => message.payload)).toEqual([
      {
        deviceInstanceId: TEST_DEVICE_INSTANCE_ID,
        deviceId: "monitor-l15",
        status: { powered: true, setupProfileId: "factory" },
      },
    ]);
  });

  it("drops an action that does not match the schema", async () => {
    const { harness, context } = await joinedContext(createTestDevice().definition);
    context.sendAction({ type: "eventMarked", eventKey: "1 bad key", at: AT });
    expect(harness.socket.sentOf("device:action")).toHaveLength(0);
    expect(harness.logger.entries.map((entry) => entry.message)).toContain(
      "Dropped an invalid payload",
    );
  });

  it("refuses to build a context before the client has joined", () => {
    const harness = createHarness();
    const audio = createRecordingAudioService(harness.clock);
    const build = (): unknown =>
      createDeviceContext({
        definition: createTestDevice().definition,
        client: harness.client,
        audio,
        clientId: TEST_CLIENT_ID,
      });
    expect(build).toThrow(DeviceHostError);
    expect(build).toThrow(expect.objectContaining({ code: "NOT_JOINED" }));
  });

  it("refuses a device without a factory setup profile", async () => {
    const harness = createHarness();
    await joinHarness(harness);
    const definition: AnyDeviceDefinition = {
      ...createTestDevice().definition,
      setupProfiles: {},
    };
    const audio = createRecordingAudioService(harness.clock);
    expect(() =>
      createDeviceContext({ definition, client: harness.client, audio, clientId: TEST_CLIENT_ID }),
    ).toThrow(expect.objectContaining({ code: "MISSING_FACTORY_PROFILE" }));
  });
});
