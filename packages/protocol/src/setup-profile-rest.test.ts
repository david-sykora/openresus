import { describe, expect, it } from "vitest";

import { monitorL15FactoryProfile } from "./devices/index.js";
import {
  CUSTOM_SETUP_PROFILE_ID_PREFIX,
  CreateSetupProfileRequestSchema,
  MAX_SETUP_PROFILE_NAME_LENGTH,
  SetupProfileDetailResponseSchema,
  SetupProfileListQuerySchema,
  SetupProfileListResponseSchema,
  SetupProfileNameSchema,
  SetupProfileSnapshotSchema,
  SetupProfileSummarySchema,
  UpdateSetupProfileRequestSchema,
  customSetupProfileId,
} from "./setup-profile-rest.js";

const FACTORY = "factory";
const DEVICE = "monitor-l15";
const CUSTOM_ID = customSetupProfileId("00000010-0000-4000-8000-000000000001");
const UPDATED_AT = 1_760_000_000_000;

const builtin = {
  id: FACTORY,
  deviceId: DEVICE,
  builtin: true as const,
  nameKey: "controlPanel.setupProfiles.builtin.factory",
};

const custom = {
  id: CUSTOM_ID,
  deviceId: DEVICE,
  builtin: false as const,
  name: "Evening course",
  baseProfileId: FACTORY,
  updatedAt: UPDATED_AT,
};

describe("custom setup profile ids", () => {
  it("custom ids are custom- followed by the injected UUID", () => {
    const uuid = "123e4567-e89b-42d3-a456-426614174000";
    expect(customSetupProfileId(uuid)).toBe(`${CUSTOM_SETUP_PROFILE_ID_PREFIX}${uuid}`);
  });

  it("rejects a UUID that is not kebab-case after the prefix", () => {
    expect(() => customSetupProfileId("NOT-A-UUID")).toThrow(Error);
  });
});

describe("setup profile REST schemas", () => {
  it("L15-SET-210 lists built-ins with nameKey and custom profiles with name and updatedAt", () => {
    const listed = SetupProfileListResponseSchema.parse({ profiles: [builtin, custom] });
    expect(listed.profiles).toEqual([builtin, custom]);
    expect(SetupProfileSummarySchema.parse(builtin)).toEqual(builtin);
    expect(SetupProfileSummarySchema.parse(custom)).toEqual(custom);
  });

  it("the list query needs a device model", () => {
    expect(SetupProfileListQuerySchema.parse({ deviceId: DEVICE })).toEqual({ deviceId: DEVICE });
    expect(SetupProfileListQuerySchema.safeParse({}).success).toBe(false);
    expect(SetupProfileListQuerySchema.safeParse({ deviceId: "monitor-x9" }).success).toBe(false);
  });

  it("the detail carries the summary and the profile values", () => {
    const builtinDetail = { ...builtin, profile: monitorL15FactoryProfile };
    const customDetail = { ...custom, profile: monitorL15FactoryProfile };
    expect(SetupProfileDetailResponseSchema.parse(builtinDetail)).toEqual(builtinDetail);
    expect(SetupProfileDetailResponseSchema.parse(customDetail)).toEqual(customDetail);
  });

  it("a create request needs a name of 1 to 40 characters, a base and values", () => {
    const request = {
      deviceId: DEVICE,
      name: "  Evening course  ",
      baseProfileId: FACTORY,
      profile: monitorL15FactoryProfile,
    };
    expect(CreateSetupProfileRequestSchema.parse(request)).toEqual({
      ...request,
      name: "Evening course",
    });
    expect(SetupProfileNameSchema.parse("a")).toBe("a");
    expect(SetupProfileNameSchema.parse("n".repeat(MAX_SETUP_PROFILE_NAME_LENGTH))).toHaveLength(
      MAX_SETUP_PROFILE_NAME_LENGTH,
    );
    expect(SetupProfileNameSchema.safeParse("").success).toBe(false);
    expect(
      SetupProfileNameSchema.safeParse("n".repeat(MAX_SETUP_PROFILE_NAME_LENGTH + 1)).success,
    ).toBe(false);
    expect(CreateSetupProfileRequestSchema.safeParse({ ...request, name: undefined }).success).toBe(
      false,
    );
  });

  it("an update needs a name, values or both", () => {
    expect(UpdateSetupProfileRequestSchema.parse({ name: "New name" })).toEqual({
      name: "New name",
    });
    expect(
      UpdateSetupProfileRequestSchema.parse({ profile: monitorL15FactoryProfile }).profile,
    ).toEqual(monitorL15FactoryProfile);
    expect(
      UpdateSetupProfileRequestSchema.parse({
        name: "Both",
        profile: monitorL15FactoryProfile,
      }).name,
    ).toBe("Both");
    expect(UpdateSetupProfileRequestSchema.safeParse({}).success).toBe(false);
  });

  it("a stored snapshot is the profile id and a copy of the values", () => {
    const snapshot = { profileId: FACTORY, profile: monitorL15FactoryProfile };
    expect(SetupProfileSnapshotSchema.parse(snapshot)).toEqual(snapshot);
    expect(SetupProfileSnapshotSchema.safeParse({ profileId: FACTORY }).success).toBe(false);
    expect(
      SetupProfileSnapshotSchema.safeParse({ profile: monitorL15FactoryProfile }).success,
    ).toBe(false);
  });
});
