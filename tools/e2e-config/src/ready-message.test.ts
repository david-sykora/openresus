import { describe, expect, it } from "vitest";

import {
  findReadyMessage,
  formatReadyLine,
  PreviewReadySchema,
  ServerReadySchema,
} from "./ready-message.js";

const READY = { event: "e2e-server-ready", apiPort: 41_000, controlPort: 41_001 } as const;

describe("ready message", () => {
  it("finds the ready line between log lines", () => {
    const output = `{"level":40,"msg":"warn"}\nplain text\n${formatReadyLine(READY)}{"x":1}\n`;
    expect(findReadyMessage(output, ServerReadySchema)).toEqual(READY);
  });

  it("gives undefined while the output has no ready line", () => {
    expect(findReadyMessage("", ServerReadySchema)).toBeUndefined();
    expect(findReadyMessage("garbage\n{not json\n", ServerReadySchema)).toBeUndefined();
  });

  it("ignores a ready line of the other server kind", () => {
    const line = formatReadyLine({ event: "e2e-preview-ready", port: 5000 });
    expect(findReadyMessage(line, ServerReadySchema)).toBeUndefined();
    expect(findReadyMessage(line, PreviewReadySchema)).toEqual({
      event: "e2e-preview-ready",
      port: 5000,
    });
  });

  it.each([0, 65_536, -1, 1.5])("ignores a ready line with the port %s", (port) => {
    const line = JSON.stringify({ ...READY, apiPort: port });
    expect(findReadyMessage(line, ServerReadySchema)).toBeUndefined();
  });

  it("ignores a ready line with a missing port or an extra field", () => {
    expect(
      findReadyMessage(JSON.stringify({ event: READY.event, apiPort: 1 }), ServerReadySchema),
    ).toBeUndefined();
    expect(
      findReadyMessage(JSON.stringify({ ...READY, extra: true }), ServerReadySchema),
    ).toBeUndefined();
  });

  it("writes exactly one line", () => {
    expect(formatReadyLine(READY).split("\n")).toHaveLength(2);
  });
});
