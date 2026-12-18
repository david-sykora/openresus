import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { ContractError } from "@openresus/device-sdk";
import { DEVICE_COMMAND_SCHEMAS } from "@openresus/protocol";

import { TemplateCommandSchema } from "./command.js";
import { templateDevice } from "./definition.js";
import { createTestHost } from "./host.test-support.js";
import { SetupProfileSchema, factoryProfile, templateSetupProfiles } from "./setup-profile.js";
import { TemplateStatusSchema } from "./status.js";

afterEach(cleanup);

describe("template manifest", () => {
  it("describes a monitor on a 1920 by 1080 stage that sends no actions", () => {
    expect(templateDevice.manifest.kind).toBe("monitor");
    expect(templateDevice.manifest.stage).toEqual({ width: 1920, height: 1080 });
    expect(templateDevice.manifest.actions).toEqual([]);
    expect(templateDevice.manifest.parameters).toEqual([]);
  });
});

describe("template command schema", () => {
  it("accepts no command and is not the command schema of another model", () => {
    expect(templateDevice.commandSchema).toBe(TemplateCommandSchema);
    expect(templateDevice.commandSchema).not.toBe(DEVICE_COMMAND_SCHEMAS["monitor-l15"]);
    expect(templateDevice.commandSchema.safeParse({ type: "setAuxPower", on: true }).success).toBe(
      false,
    );
  });
});

describe("template setup profile", () => {
  it("has the factory profile and it passes the schema", () => {
    expect(Object.keys(templateSetupProfiles)).toEqual(["factory"]);
    expect(templateDevice.setupProfiles).toBe(templateSetupProfiles);
    expect(SetupProfileSchema.safeParse(factoryProfile).success).toBe(true);
  });

  it("rejects a profile with an unknown field or a wrong type", () => {
    expect(SetupProfileSchema.safeParse({ startsPowered: false, other: 1 }).success).toBe(false);
    expect(SetupProfileSchema.safeParse({ startsPowered: "yes" }).success).toBe(false);
    expect(SetupProfileSchema.safeParse({}).success).toBe(false);
  });
});

describe("template status", () => {
  it("accepts the one status field and rejects anything else", () => {
    expect(TemplateStatusSchema.safeParse({ powered: true }).success).toBe(true);
    expect(TemplateStatusSchema.safeParse({ powered: 1 }).success).toBe(false);
    expect(TemplateStatusSchema.safeParse({ powered: true, other: 1 }).success).toBe(false);
  });
});

describe("template setup fields", () => {
  it("provides one descriptor for the only leaf and no derived values", () => {
    expect(templateDevice.setupFields.map((field) => field.path)).toEqual(["startsPowered"]);
    expect(templateDevice.setupFields[0]?.control).toBe("toggle");
    expect(templateDevice.derivedSetupValues).toEqual([]);
  });
});

describe("template createDevice", () => {
  it("rejects a setup profile that does not match the schema", () => {
    const { context } = createTestHost(factoryProfile);
    expect(() => templateDevice.createDevice({ ...context, setup: { startsPowered: 1 } })).toThrow(
      ContractError,
    );
  });

  it("creates a device that renders its view and reports its status", () => {
    const { context, statuses } = createTestHost(factoryProfile);
    const instance = templateDevice.createDevice(context);
    const view = render(() => <instance.View />);
    expect(view.getByTestId("device-template")).toBeTruthy();
    expect(instance.status()).toEqual({ powered: false });
    expect(statuses).toEqual([{ powered: false }]);
    instance.dispose();
  });
});
