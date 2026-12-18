import { describe, expect, it, vi } from "vitest";

import { isAckCallback, rejection, sendAck } from "./ack.js";

describe("isAckCallback", () => {
  it("accepts a function and nothing else", () => {
    expect(isAckCallback(() => undefined)).toBe(true);
    for (const value of [undefined, null, "ack", 1, {}, []]) {
      expect(isAckCallback(value)).toBe(false);
    }
  });
});

describe("rejection", () => {
  it("builds a failure with the error code and the fixed message", () => {
    expect(rejection("unauthorized", "No")).toEqual({
      ok: false,
      error: "unauthorized",
      message: "No",
    });
  });
});

describe("sendAck", () => {
  it("passes the reply to the callback", () => {
    const callback = vi.fn();
    sendAck(callback, { ok: true });
    expect(callback).toHaveBeenCalledExactlyOnceWith({ ok: true });
  });

  it("does nothing when the client sent no callback or something else", () => {
    expect(() => {
      sendAck(undefined, { ok: true });
      sendAck("callback", { ok: true });
    }).not.toThrow();
  });
});
