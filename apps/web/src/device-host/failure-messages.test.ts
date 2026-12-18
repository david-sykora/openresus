import { describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { DEVICE_REMOVED_MESSAGE, ErrorCodeSchema } from "@openresus/protocol";

import {
  PLAIN_FAILURES,
  joinFailureOf,
  pageFailureText,
  publicInfoErrorText,
} from "./failure-messages.js";

const LOCAL_FAILURES = ["invalidCode", "removed", "timeout", "invalidAck", "unavailable"];

describe("failure messages", () => {
  it("has a text for every error code and every local failure", () => {
    expect([...PLAIN_FAILURES].sort()).toEqual(
      [...ErrorCodeSchema.options, ...LOCAL_FAILURES].sort(),
    );
  });

  it.each(["en", "cs"])("has a catalogue text in %s for every failure", (locale) => {
    const onMissing = vi.fn();
    const translator = createTranslator({ locale, catalogues, onMissing });
    for (const failure of PLAIN_FAILURES) {
      expect(pageFailureText(translator, failure, "monitor-l15")).not.toBe("");
    }
    expect(pageFailureText(translator, "unknownDevice", "monitor-l15")).toContain("monitor-l15");
    expect(onMissing).not.toHaveBeenCalled();
  });

  it("MP-08 maps scenarioNeedsMonitor to its own text: the join of a model that cannot run the scenario", () => {
    const translator = createTranslator({ locale: "en", catalogues });

    expect(PLAIN_FAILURES).toContain("scenarioNeedsMonitor");
    expect(pageFailureText(translator, "scenarioNeedsMonitor", "monitor-b8")).toBe(
      translator.t("common.deviceHost.error.scenarioNeedsMonitor"),
    );
    expect(joinFailureOf({ ok: false, error: "scenarioNeedsMonitor" })).toBe(
      "scenarioNeedsMonitor",
    );
  });

  it("names the device in the unknown device text", () => {
    const translator = createTranslator({ locale: "en", catalogues });
    expect(pageFailureText(translator, "unknownDevice", "pump-9")).toBe(
      translator.t("common.deviceHost.error.unknownDevice", { deviceId: "pump-9" }),
    );
  });

  it("maps the failures of the public lookup to texts", () => {
    const translator = createTranslator({ locale: "en", catalogues });
    expect(publicInfoErrorText(translator, "notFound")).toBe(
      translator.t("common.deviceHost.error.notFound"),
    );
    expect(publicInfoErrorText(translator, "sessionEnded")).toBe(
      translator.t("common.deviceHost.error.sessionEnded"),
    );
  });

  it("tells a removed device from a full session by the message of the conflict", () => {
    expect(joinFailureOf({ ok: false, error: "conflict", message: DEVICE_REMOVED_MESSAGE })).toBe(
      "removed",
    );
    expect(joinFailureOf({ ok: false, error: "conflict" })).toBe("conflict");
    expect(joinFailureOf({ ok: false, error: "conflict", message: "session is full" })).toBe(
      "conflict",
    );
    expect(joinFailureOf({ ok: false, error: "notFound", message: DEVICE_REMOVED_MESSAGE })).toBe(
      "notFound",
    );
  });

  it.each(["en", "cs"])("has its own text in %s for a removed device", (locale) => {
    const translator = createTranslator({ locale, catalogues });
    const removed = pageFailureText(translator, "removed", "monitor-l15");

    expect(removed).toBe(translator.t("common.deviceHost.error.removed"));
    expect(removed).not.toBe(pageFailureText(translator, "conflict", "monitor-l15"));
  });
});
