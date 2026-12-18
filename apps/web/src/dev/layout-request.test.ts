import { describe, expect, it } from "vitest";

import { resolveDevLayoutRequest } from "./layout-request.js";

describe("resolveDevLayoutRequest", () => {
  it("resolves a registered device ID to its entry", () => {
    const request = resolveDevLayoutRequest({ deviceId: "monitor-l15" });
    expect(request.deviceId).toBe("monitor-l15");
    expect(request.entry?.id).toBe("monitor-l15");
  });

  it("keeps an unknown device ID but has no entry", () => {
    expect(resolveDevLayoutRequest({ deviceId: "nope" })).toEqual({
      deviceId: "nope",
      entry: undefined,
    });
  });

  it("treats a missing device ID as empty and unknown", () => {
    expect(resolveDevLayoutRequest({})).toEqual({ deviceId: "", entry: undefined });
    expect(resolveDevLayoutRequest({ deviceId: undefined })).toEqual({
      deviceId: "",
      entry: undefined,
    });
  });

  it("does not resolve inherited object keys", () => {
    expect(resolveDevLayoutRequest({ deviceId: "__proto__" }).entry).toBeUndefined();
    expect(resolveDevLayoutRequest({ deviceId: "constructor" }).entry).toBeUndefined();
  });
});
