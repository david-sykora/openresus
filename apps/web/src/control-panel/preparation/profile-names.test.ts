import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { SetupProfileSummarySchema, customSetupProfileId } from "@openresus/protocol";

import { profileIdLabel, profileLabel } from "./profile-names.js";

const translator = createTranslator({ locale: "en", catalogues });

describe("profile names", () => {
  it("shows a custom name and the id of an unknown built-in key", () => {
    const custom = SetupProfileSummarySchema.parse({
      id: customSetupProfileId("123e4567-e89b-42d3-a456-426614174000"),
      deviceId: "monitor-l15",
      builtin: false,
      name: "Night shift",
      baseProfileId: "factory",
      updatedAt: 0,
    });
    expect(profileLabel(translator.t, custom)).toBe("Night shift");
    const unknown = SetupProfileSummarySchema.parse({
      id: "factory",
      deviceId: "monitor-l15",
      builtin: true,
      nameKey: "common.app.name",
    });
    expect(profileLabel(translator.t, unknown)).toBe("factory");
  });

  it("labels a known built-in id before the profile list loads", () => {
    expect(profileIdLabel(translator.t, "factory")).toBe("Factory");
    expect(profileIdLabel(translator.t, "als-training")).toBe("ALS training");
    expect(profileIdLabel(translator.t, "custom-unknown")).toBe("custom-unknown");
  });

  it.each([
    ["en", "Alarm training"],
    ["cs", "Trénink alarmů"],
    ["uk", "Тренування тривог"],
  ] as const)(
    "names the built-in MonitorB8 profile alarm-training in %s, in the list and before it loads",
    (locale, name) => {
      const localized = createTranslator({ locale, catalogues });
      const builtin = SetupProfileSummarySchema.parse({
        id: "alarm-training",
        deviceId: "monitor-b8",
        builtin: true,
        nameKey: "controlPanel.setupProfiles.builtin.alarmTraining",
      });
      expect(profileLabel(localized.t, builtin)).toBe(name);
      expect(profileIdLabel(localized.t, "alarm-training")).toBe(name);
    },
  );
});
