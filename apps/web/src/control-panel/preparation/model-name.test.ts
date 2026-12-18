import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { deviceRegistry } from "../../devices/registry.js";
import { modelName } from "./model-name.js";

describe("model name", () => {
  it("uses the model title, and the id when the model is unknown", () => {
    const translator = createTranslator({ locale: "en", catalogues });
    expect(modelName(translator, "monitor-l15", deviceRegistry)).toBe("MonitorL15");
    expect(modelName(translator, "unknown-model", deviceRegistry)).toBe("unknown-model");
  });
});
