import { describe, expect, it } from "vitest";

import { hostMappingArgument } from "./browser-origin.js";

describe("browser origin", () => {
  it("maps the host and port the pages use to the host and port of the worker's server", () => {
    expect(hostMappingArgument("http://127.0.0.1:4173", "http://127.0.0.1:41234")).toBe(
      "--host-resolver-rules=MAP 127.0.0.1:4173 127.0.0.1:41234",
    );
  });

  it("ignores the scheme and the path of the origins", () => {
    expect(hostMappingArgument("http://127.0.0.1:4173/", "http://localhost:5000/x")).toBe(
      "--host-resolver-rules=MAP 127.0.0.1:4173 localhost:5000",
    );
  });
});
