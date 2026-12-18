import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AppError } from "@openresus/kernel";

import { ConfigError } from "./config-error.js";
import {
  DEFAULT_HOST,
  DEFAULT_LOG_LEVEL,
  DEFAULT_MAX_DEVICES_PER_SESSION,
  DEFAULT_MAX_INSTRUCTORS_PER_SESSION,
  DEFAULT_MAX_SESSIONS_PER_IP_PER_HOUR,
  DEFAULT_PORT,
  DEFAULT_SESSION_RETENTION_DAYS,
  loadConfig,
} from "./config.js";

import type { EnvironmentVariables } from "./config.js";

const VALID_ENV: EnvironmentVariables = {
  OPENRESUS_DB_PATH: "./data/test.sqlite",
  PUBLIC_ORIGIN: "http://localhost:5173",
};

function withEnv(overrides: EnvironmentVariables): EnvironmentVariables {
  return { ...VALID_ENV, ...overrides };
}

function problemsOf(env: EnvironmentVariables): readonly string[] {
  try {
    loadConfig(env);
  } catch (error: unknown) {
    // The test inspects the error the loader reports; anything else is a failure.
    if (error instanceof ConfigError) {
      return error.problems;
    }
    throw error;
  }
  throw new Error("loadConfig did not throw");
}

describe("loadConfig", () => {
  it("applies the defaults for PORT, HOST, LOG_LEVEL and SESSION_RETENTION_DAYS", () => {
    expect(loadConfig(VALID_ENV)).toEqual({
      port: DEFAULT_PORT,
      host: DEFAULT_HOST,
      dbPath: "./data/test.sqlite",
      publicOrigins: ["http://localhost:5173"],
      logLevel: DEFAULT_LOG_LEVEL,
      sessionRetentionDays: DEFAULT_SESSION_RETENTION_DAYS,
      maxSessionsPerIpPerHour: DEFAULT_MAX_SESSIONS_PER_IP_PER_HOUR,
      maxDevicesPerSession: DEFAULT_MAX_DEVICES_PER_SESSION,
      maxInstructorsPerSession: DEFAULT_MAX_INSTRUCTORS_PER_SESSION,
      trustProxy: false,
    });
  });

  it("uses the documented defaults 3000, 127.0.0.1, info and 30", () => {
    const config = loadConfig(VALID_ENV);
    expect([config.port, config.host, config.logLevel, config.sessionRetentionDays]).toEqual([
      3000,
      "127.0.0.1",
      "info",
      30,
    ]);
  });

  it("reads every variable from the environment", () => {
    const config = loadConfig({
      PORT: "8080",
      HOST: "0.0.0.0",
      OPENRESUS_DB_PATH: "/var/lib/openresus/db.sqlite",
      PUBLIC_ORIGIN: "https://sim.example.org",
      LOG_LEVEL: "debug",
      SESSION_RETENTION_DAYS: "7",
      MAX_SESSIONS_PER_IP_PER_HOUR: "5",
      MAX_DEVICES_PER_SESSION: "3",
      MAX_INSTRUCTORS_PER_SESSION: "2",
      TRUST_PROXY: "2",
    });
    expect(config).toEqual({
      port: 8080,
      host: "0.0.0.0",
      dbPath: "/var/lib/openresus/db.sqlite",
      publicOrigins: ["https://sim.example.org"],
      logLevel: "debug",
      sessionRetentionDays: 7,
      maxSessionsPerIpPerHour: 5,
      maxDevicesPerSession: 3,
      maxInstructorsPerSession: 2,
      trustProxy: 2,
    });
  });

  it("defaults MAX_DEVICES_PER_SESSION to 8 and MAX_INSTRUCTORS_PER_SESSION to 4", () => {
    expect(DEFAULT_MAX_DEVICES_PER_SESSION).toBe(8);
    expect(DEFAULT_MAX_INSTRUCTORS_PER_SESSION).toBe(4);
    const config = loadConfig(VALID_ENV);
    expect([config.maxDevicesPerSession, config.maxInstructorsPerSession]).toEqual([8, 4]);
  });

  it("reads the socket limits and accepts 1 as the smallest value", () => {
    const config = loadConfig(
      withEnv({ MAX_DEVICES_PER_SESSION: "1", MAX_INSTRUCTORS_PER_SESSION: "100" }),
    );
    expect([config.maxDevicesPerSession, config.maxInstructorsPerSession]).toEqual([1, 100]);
  });

  it.each(["MAX_DEVICES_PER_SESSION", "MAX_INSTRUCTORS_PER_SESSION"])(
    "rejects 0 and malformed values of %s",
    (name) => {
      for (const value of ["0", "-1", "2.5", "abc", "", " 3"]) {
        expect(problemsOf(withEnv({ [name]: value }))).toEqual([
          expect.stringContaining(`${name}:`),
        ]);
      }
    },
  );

  it("defaults MAX_SESSIONS_PER_IP_PER_HOUR to 20 and reads a configured value", () => {
    expect(DEFAULT_MAX_SESSIONS_PER_IP_PER_HOUR).toBe(20);
    expect(loadConfig(VALID_ENV).maxSessionsPerIpPerHour).toBe(20);
    expect(
      loadConfig(withEnv({ MAX_SESSIONS_PER_IP_PER_HOUR: "100" })).maxSessionsPerIpPerHour,
    ).toBe(100);
  });

  it("accepts MAX_SESSIONS_PER_IP_PER_HOUR of 1 and rejects 0", () => {
    expect(loadConfig(withEnv({ MAX_SESSIONS_PER_IP_PER_HOUR: "1" })).maxSessionsPerIpPerHour).toBe(
      1,
    );
    expect(problemsOf(withEnv({ MAX_SESSIONS_PER_IP_PER_HOUR: "0" }))).toEqual([
      expect.stringContaining("MAX_SESSIONS_PER_IP_PER_HOUR:"),
    ]);
  });

  it.each(["abc", "", "-1", "2.5", "1e3", " 5"])(
    "rejects the MAX_SESSIONS_PER_IP_PER_HOUR %j",
    (value) => {
      expect(problemsOf(withEnv({ MAX_SESSIONS_PER_IP_PER_HOUR: value }))).toEqual([
        expect.stringContaining("MAX_SESSIONS_PER_IP_PER_HOUR:"),
      ]);
    },
  );

  it("leaves TRUST_PROXY off when it is unset or false", () => {
    expect(loadConfig(VALID_ENV).trustProxy).toBe(false);
    expect(loadConfig(withEnv({ TRUST_PROXY: "false" })).trustProxy).toBe(false);
  });

  it("reads a positive whole number of trusted hops", () => {
    expect(loadConfig(withEnv({ TRUST_PROXY: "1" })).trustProxy).toBe(1);
    expect(loadConfig(withEnv({ TRUST_PROXY: "3" })).trustProxy).toBe(3);
  });

  it.each(["0", "-1", "true", "FALSE", "", "1.5", "two", " 1", "99999999999999999999"])(
    "rejects the TRUST_PROXY %j",
    (value) => {
      expect(problemsOf(withEnv({ TRUST_PROXY: value }))).toEqual([
        expect.stringContaining("TRUST_PROXY:"),
      ]);
    },
  );

  it("ignores variables that are not part of the configuration", () => {
    expect(loadConfig(withEnv({ PATH: "/usr/bin", HOME: "/home/x" })).port).toBe(DEFAULT_PORT);
  });

  it("reduces PUBLIC_ORIGIN to its origin", () => {
    expect(loadConfig(withEnv({ PUBLIC_ORIGIN: "https://sim.example.org:8443/app/?x=1" }))).toEqual(
      expect.objectContaining({ publicOrigins: ["https://sim.example.org:8443"] }),
    );
  });

  it("reads a comma-separated list of origins", () => {
    const config = loadConfig(
      withEnv({ PUBLIC_ORIGIN: "http://localhost:5173,http://192.168.1.20:5173" }),
    );

    expect(config.publicOrigins).toEqual(["http://localhost:5173", "http://192.168.1.20:5173"]);
  });

  it("trims whitespace around every origin and reduces each one to its origin", () => {
    const config = loadConfig(
      withEnv({ PUBLIC_ORIGIN: " http://localhost:5173/ ,\thttps://sim.example.org:8443/app " }),
    );

    expect(config.publicOrigins).toEqual(["http://localhost:5173", "https://sim.example.org:8443"]);
  });

  it("lists an origin once however often it is given", () => {
    const config = loadConfig(
      withEnv({ PUBLIC_ORIGIN: "http://localhost:5173,http://localhost:5173/x" }),
    );

    expect(config.publicOrigins).toEqual(["http://localhost:5173"]);
  });

  it.each([
    "http://localhost:5173,",
    ",http://localhost:5173",
    "http://localhost:5173,,http://192.168.1.20:5173",
    "http://localhost:5173,not a url",
    "http://localhost:5173,ftp://example.org",
    " , ",
  ])("rejects the origin list %j as one problem", (list) => {
    expect(problemsOf(withEnv({ PUBLIC_ORIGIN: list }))).toEqual([
      expect.stringMatching(/^PUBLIC_ORIGIN: .*separated by commas/),
    ]);
  });

  it("accepts the boundary ports 0 and 65535", () => {
    expect(loadConfig(withEnv({ PORT: "0" })).port).toBe(0);
    expect(loadConfig(withEnv({ PORT: "65535" })).port).toBe(65_535);
  });

  it("rejects the port 65536", () => {
    expect(problemsOf(withEnv({ PORT: "65536" }))).toEqual([expect.stringMatching(/^PORT: /)]);
  });

  it.each(["abc", "", "-1", "80.5", "1e3", " 80"])("rejects the PORT %j", (port) => {
    expect(problemsOf(withEnv({ PORT: port }))).toEqual([
      expect.stringMatching(/^PORT: .*whole number/),
    ]);
  });

  it("accepts SESSION_RETENTION_DAYS of 1 and rejects 0 and a non-number", () => {
    expect(loadConfig(withEnv({ SESSION_RETENTION_DAYS: "1" })).sessionRetentionDays).toBe(1);
    expect(problemsOf(withEnv({ SESSION_RETENTION_DAYS: "0" }))).toEqual([
      expect.stringMatching(/^SESSION_RETENTION_DAYS: /),
    ]);
    expect(problemsOf(withEnv({ SESSION_RETENTION_DAYS: "many" }))).toEqual([
      expect.stringMatching(/^SESSION_RETENTION_DAYS: .*whole number/),
    ]);
  });

  it("accepts every log level and rejects an unknown one", () => {
    for (const level of ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const) {
      expect(loadConfig(withEnv({ LOG_LEVEL: level })).logLevel).toBe(level);
    }
    expect(problemsOf(withEnv({ LOG_LEVEL: "verbose" }))).toEqual([
      expect.stringMatching(/^LOG_LEVEL: /),
    ]);
  });

  it("rejects a PUBLIC_ORIGIN that is not an http or https URL", () => {
    for (const origin of ["localhost:5173", "not a url", "ftp://example.org", ""]) {
      expect(problemsOf(withEnv({ PUBLIC_ORIGIN: origin }))).toEqual([
        expect.stringMatching(/^PUBLIC_ORIGIN: /),
      ]);
    }
  });

  it("requires OPENRESUS_DB_PATH and PUBLIC_ORIGIN", () => {
    expect(problemsOf({})).toEqual([
      "OPENRESUS_DB_PATH: is required",
      expect.stringMatching(/^PUBLIC_ORIGIN: /),
    ]);
  });

  it("rejects an empty OPENRESUS_DB_PATH and an empty HOST", () => {
    expect(problemsOf(withEnv({ OPENRESUS_DB_PATH: "", HOST: "" }))).toEqual([
      expect.stringMatching(/^HOST: /),
      expect.stringMatching(/^OPENRESUS_DB_PATH: /),
    ]);
  });

  it("throws a ConfigError that lists every problem", () => {
    const env: EnvironmentVariables = {
      PORT: "x",
      LOG_LEVEL: "loud",
      SESSION_RETENTION_DAYS: "0",
    };
    let thrown: unknown;
    try {
      loadConfig(env);
    } catch (error: unknown) {
      // The test needs the thrown value to inspect it.
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ConfigError);
    if (!(thrown instanceof ConfigError)) {
      throw new Error("expected a ConfigError");
    }
    expect(thrown.code).toBe("INVALID_CONFIG");
    expect(thrown.name).toBe("ConfigError");
    expect(thrown.problems.map((problem) => problem.split(":")[0])).toEqual([
      "PORT",
      "OPENRESUS_DB_PATH",
      "PUBLIC_ORIGIN",
      "LOG_LEVEL",
      "SESSION_RETENTION_DAYS",
    ]);
    for (const problem of thrown.problems) {
      expect(thrown.message).toContain(`- ${problem}`);
    }
  });

  it("TS-21 throws an AppError subclass", () => {
    expect(() => loadConfig({})).toThrow(AppError);
  });
});

describe("loadConfig WEB_ROOT", () => {
  let directory = "";

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "openresus-config-"));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it("leaves webRoot out when WEB_ROOT is unset", () => {
    const config = loadConfig(VALID_ENV);
    expect(config.webRoot).toBeUndefined();
    expect("webRoot" in config).toBe(false);
  });

  it("accepts an absolute directory that contains index.html", () => {
    writeFileSync(join(directory, "index.html"), "<!doctype html>");
    expect(loadConfig(withEnv({ WEB_ROOT: directory })).webRoot).toBe(directory);
  });

  it("rejects a relative path", () => {
    expect(problemsOf(withEnv({ WEB_ROOT: "apps/web/dist" }))).toEqual([
      "WEB_ROOT: must be an absolute path",
    ]);
  });

  it("rejects an empty value", () => {
    expect(problemsOf(withEnv({ WEB_ROOT: "" }))).toEqual(["WEB_ROOT: must be an absolute path"]);
  });

  it("rejects a directory that does not exist", () => {
    expect(problemsOf(withEnv({ WEB_ROOT: join(directory, "missing") }))).toEqual([
      "WEB_ROOT: must be an existing directory",
    ]);
  });

  it("rejects a file instead of a directory", () => {
    const file = join(directory, "index.html");
    writeFileSync(file, "<!doctype html>");
    expect(problemsOf(withEnv({ WEB_ROOT: file }))).toEqual([
      "WEB_ROOT: must be an existing directory",
    ]);
  });

  it("rejects a directory without index.html", () => {
    writeFileSync(join(directory, "other.html"), "<!doctype html>");
    expect(problemsOf(withEnv({ WEB_ROOT: directory }))).toEqual([
      "WEB_ROOT: must contain index.html",
    ]);
  });

  it("reports a bad WEB_ROOT next to the other problems", () => {
    expect(problemsOf({ WEB_ROOT: "dist" }).map((problem) => problem.split(":")[0])).toEqual([
      "OPENRESUS_DB_PATH",
      "PUBLIC_ORIGIN",
      "WEB_ROOT",
    ]);
  });
});
