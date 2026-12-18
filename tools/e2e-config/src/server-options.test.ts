import { describe, expect, it } from "vitest";

import { E2eConfigError } from "./e2e-config-error.js";
import { parsePreviewOptions, parseServerOptions } from "./server-options.js";

function without(
  source: Readonly<Record<string, string>>,
  name: string,
): Readonly<Record<string, string>> {
  return Object.fromEntries(Object.entries(source).filter(([key]) => key !== name));
}

const SERVER_SOURCE: Readonly<Record<string, string>> = {
  E2E_HOST: "127.0.0.1",
  E2E_API_PORT: "0",
  E2E_CONTROL_PORT: "0",
  E2E_PUBLIC_ORIGIN: "http://127.0.0.1:4173",
};

const PREVIEW_SOURCE: Readonly<Record<string, string>> = {
  E2E_HOST: "127.0.0.1",
  E2E_PREVIEW_PORT: "0",
  E2E_API_ORIGIN: "http://127.0.0.1:41000",
};

describe("session server options", () => {
  it("reads valid options, port 0 included", () => {
    expect(parseServerOptions(SERVER_SOURCE)).toEqual({
      host: "127.0.0.1",
      apiPort: 0,
      controlPort: 0,
      publicOrigin: "http://127.0.0.1:4173",
    });
  });

  it("accepts the lowest and the highest port", () => {
    const options = parseServerOptions({
      ...SERVER_SOURCE,
      E2E_API_PORT: "1",
      E2E_CONTROL_PORT: "65535",
    });
    expect(options.apiPort).toBe(1);
    expect(options.controlPort).toBe(65_535);
  });

  it.each(["E2E_HOST", "E2E_API_PORT", "E2E_CONTROL_PORT", "E2E_PUBLIC_ORIGIN"])(
    "rejects a missing %s and names it",
    (name) => {
      const rest = without(SERVER_SOURCE, name);
      expect(() => parseServerOptions(rest)).toThrow(E2eConfigError);
      expect(() => parseServerOptions(rest)).toThrow(name);
    },
  );

  it.each(["65536", "-1", "abc", "1.5", ""])("rejects the port %j", (port) => {
    expect(() => parseServerOptions({ ...SERVER_SOURCE, E2E_API_PORT: port })).toThrow(
      E2eConfigError,
    );
  });

  it("rejects an origin that is not a URL and an empty host", () => {
    expect(() => parseServerOptions({ ...SERVER_SOURCE, E2E_PUBLIC_ORIGIN: "nope" })).toThrow(
      /E2E_PUBLIC_ORIGIN/u,
    );
    expect(() => parseServerOptions({ ...SERVER_SOURCE, E2E_HOST: "" })).toThrow(/E2E_HOST/u);
  });
});

describe("preview server options", () => {
  it("reads valid options", () => {
    expect(parsePreviewOptions(PREVIEW_SOURCE)).toEqual({
      host: "127.0.0.1",
      port: 0,
      apiOrigin: "http://127.0.0.1:41000",
    });
  });

  it("rejects a missing port, a port out of range and a bad origin", () => {
    const withoutPort = without(PREVIEW_SOURCE, "E2E_PREVIEW_PORT");
    expect(() => parsePreviewOptions(withoutPort)).toThrow(/E2E_PREVIEW_PORT/u);
    expect(() => parsePreviewOptions({ ...PREVIEW_SOURCE, E2E_PREVIEW_PORT: "70000" })).toThrow(
      E2eConfigError,
    );
    expect(() => parsePreviewOptions({ ...PREVIEW_SOURCE, E2E_API_ORIGIN: "x" })).toThrow(
      /E2E_API_ORIGIN/u,
    );
  });
});
