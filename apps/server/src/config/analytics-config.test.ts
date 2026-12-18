import { describe, expect, it } from "vitest";

import { readAnalytics } from "./analytics-config.js";
import { ConfigError } from "./config-error.js";
import { loadConfig } from "./config.js";

import type { EnvironmentVariables } from "./config.js";

const WEBSITE_ID = "123e4567-e89b-42d3-a456-426614174000";
const SCRIPT_URL = "https://analytics.example.org/script.js";
const RECORDER_URL = "https://analytics.example.org/recorder.js";

const BASE_ENV: EnvironmentVariables = {
  OPENRESUS_DB_PATH: "./data/test.sqlite",
  PUBLIC_ORIGIN: "http://localhost:5173",
};

const ON_ENV: EnvironmentVariables = {
  ANALYTICS_SCRIPT_URL: SCRIPT_URL,
  ANALYTICS_WEBSITE_ID: WEBSITE_ID,
};

function problemsOf(env: EnvironmentVariables): readonly string[] {
  try {
    loadConfig({ ...BASE_ENV, ...env });
  } catch (error: unknown) {
    // The test inspects the error the loader reports; anything else is a failure.
    if (error instanceof ConfigError) {
      return error.problems;
    }
    throw error;
  }
  throw new Error("loadConfig did not throw");
}

describe("analytics variables", () => {
  it("AN-01 leaves analytics absent when no variable is set", () => {
    const config = loadConfig(BASE_ENV);
    expect(config.analytics).toBeUndefined();
    expect("analytics" in config).toBe(false);
  });

  it("AN-01 switches analytics on with the script address and the website id", () => {
    expect(loadConfig({ ...BASE_ENV, ...ON_ENV }).analytics).toEqual({
      provider: "umami",
      scriptUrl: SCRIPT_URL,
      websiteId: WEBSITE_ID,
      origin: "https://analytics.example.org",
    });
  });

  it("AN-01 adds the recorder address when it is on the origin of the script", () => {
    const analytics = loadConfig({
      ...BASE_ENV,
      ...ON_ENV,
      ANALYTICS_RECORDER_URL: RECORDER_URL,
    }).analytics;
    expect(analytics?.recorderUrl).toBe(RECORDER_URL);
    expect(analytics?.origin).toBe("https://analytics.example.org");
  });

  it("AN-01 takes the origin from the script address: port kept, path and query dropped", () => {
    const analytics = loadConfig({
      ...BASE_ENV,
      ANALYTICS_SCRIPT_URL: "http://stats.example.org:8080/a/b/script.js?x=1#y",
      ANALYTICS_WEBSITE_ID: WEBSITE_ID,
    }).analytics;
    expect(analytics?.origin).toBe("http://stats.example.org:8080");
  });

  it("AN-01 accepts an address with an IPv6 host and a default port", () => {
    const analytics = loadConfig({
      ...BASE_ENV,
      ANALYTICS_SCRIPT_URL: "http://[::1]:3001/script.js",
      ANALYTICS_WEBSITE_ID: WEBSITE_ID,
    }).analytics;
    expect(analytics?.origin).toBe("http://[::1]:3001");
    const standard = readAnalytics({
      ANALYTICS_SCRIPT_URL: "https://stats.example.org:443/script.js",
      ANALYTICS_WEBSITE_ID: WEBSITE_ID,
    });
    expect(standard.analytics?.origin).toBe("https://stats.example.org");
  });

  it("AN-01 refuses a script address without the website id and names the variable", () => {
    expect(problemsOf({ ANALYTICS_SCRIPT_URL: SCRIPT_URL })).toEqual([
      "ANALYTICS_WEBSITE_ID: is required when ANALYTICS_SCRIPT_URL is set",
    ]);
  });

  it("AN-01 refuses a website id without the script address and names the variable", () => {
    expect(problemsOf({ ANALYTICS_WEBSITE_ID: WEBSITE_ID })).toEqual([
      "ANALYTICS_SCRIPT_URL: is required when ANALYTICS_WEBSITE_ID is set",
    ]);
  });

  it("AN-01 refuses a recorder address without the other two variables", () => {
    expect(problemsOf({ ANALYTICS_RECORDER_URL: RECORDER_URL })).toEqual([
      expect.stringContaining("ANALYTICS_RECORDER_URL: needs"),
    ]);
    expect(
      problemsOf({ ANALYTICS_RECORDER_URL: RECORDER_URL, ANALYTICS_SCRIPT_URL: SCRIPT_URL }),
    ).toEqual([
      "ANALYTICS_WEBSITE_ID: is required when ANALYTICS_SCRIPT_URL is set",
      expect.stringContaining("ANALYTICS_RECORDER_URL: needs"),
    ]);
  });

  it("AN-01 refuses a recorder on another origin, another port or another scheme", () => {
    for (const recorder of [
      "https://other.example.org/recorder.js",
      "https://analytics.example.org:8443/recorder.js",
      "http://analytics.example.org/recorder.js",
    ]) {
      expect(problemsOf({ ...ON_ENV, ANALYTICS_RECORDER_URL: recorder })).toEqual([
        "ANALYTICS_RECORDER_URL: must be on the same origin as ANALYTICS_SCRIPT_URL",
      ]);
    }
  });

  it.each(["ANALYTICS_SCRIPT_URL", "ANALYTICS_WEBSITE_ID", "ANALYTICS_RECORDER_URL"])(
    "AN-01 refuses an empty %s and names it",
    (name) => {
      expect(problemsOf({ ...ON_ENV, ANALYTICS_RECORDER_URL: RECORDER_URL, [name]: "" })).toEqual([
        expect.stringContaining(`${name}:`),
      ]);
    },
  );

  it.each([
    ["an ftp address", "ftp://analytics.example.org/script.js"],
    ["a file address", "file:///etc/passwd"],
    ["a javascript address", "javascript:alert(1)"],
    ["text that is no URL", "analytics.example.org/script.js"],
    ["a relative path", "/script.js"],
  ])("AN-01 refuses %s as the script address", (_label, value) => {
    expect(problemsOf({ ...ON_ENV, ANALYTICS_SCRIPT_URL: value })).toEqual([
      "ANALYTICS_SCRIPT_URL: must be an http or https URL",
    ]);
  });

  it("AN-01 refuses a recorder address that is no http or https URL", () => {
    expect(
      problemsOf({ ...ON_ENV, ANALYTICS_RECORDER_URL: "ftp://analytics.example.org/r.js" }),
    ).toEqual(["ANALYTICS_RECORDER_URL: must be an http or https URL"]);
  });

  it.each(["not-a-uuid", "123e4567e89b42d3a456426614174000", `${WEBSITE_ID}0`, " "])(
    "AN-01 refuses the website id %j",
    (value) => {
      expect(problemsOf({ ...ON_ENV, ANALYTICS_WEBSITE_ID: value })).toEqual([
        "ANALYTICS_WEBSITE_ID: must be a UUID",
      ]);
    },
  );

  it("AN-01 refuses a host that could end a policy directive", () => {
    for (const host of ["a;b.example.org", "a,b.example.org", "a'b.example.org"]) {
      expect(problemsOf({ ...ON_ENV, ANALYTICS_SCRIPT_URL: `https://${host}/script.js` })).toEqual([
        "ANALYTICS_SCRIPT_URL: the host may only hold letters, digits, dots and dashes",
      ]);
    }
  });

  it("AN-01 lists the analytics problems together with the other problems of the environment", () => {
    expect(problemsOf({ PORT: "abc", ANALYTICS_SCRIPT_URL: SCRIPT_URL })).toEqual([
      expect.stringContaining("PORT:"),
      "ANALYTICS_WEBSITE_ID: is required when ANALYTICS_SCRIPT_URL is set",
    ]);
  });

  it("AN-01 reads nothing from an empty analytics reading of a set that is off", () => {
    expect(readAnalytics({})).toEqual({ problems: [] });
  });
});
