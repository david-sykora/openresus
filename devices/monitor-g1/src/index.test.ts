import { describe, expect, it } from "vitest";

import { monitorG1 } from "./definition.js";
import * as entry from "./index.js";

describe("the package entry of MonitorG1", () => {
  it("the entry exports the definition for the device registry and nothing else", () => {
    expect(Object.keys(entry)).toEqual(["monitorG1"]);
    expect(entry.monitorG1).toBe(monitorG1);
  });
});
