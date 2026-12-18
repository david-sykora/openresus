import { afterEach, describe, expect, it } from "vitest";

import { allOriginsSecure, createHelmetOptions } from "./content-security-policy.js";
import { createTestServer } from "./fixtures.test-support.js";

import type { TestServer } from "./fixtures.test-support.js";

const UPGRADE = "upgrade-insecure-requests";
const HTTP_ORIGIN = "http://openresus.local";
const HTTPS_ORIGIN = "https://openresus.example.org";
const HTTPS_ORIGIN_OTHER = "https://other.example.org:8443";

let server: TestServer | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

async function directivesFor(origins: readonly string[]): Promise<readonly string[]> {
  await server?.close();
  server = createTestServer({ config: { publicOrigins: origins } });
  const response = await server.app.inject({ method: "GET", url: "/api/health" });
  return String(response.headers["content-security-policy"])
    .split(";")
    .map((directive) => directive.trim());
}

describe("Content Security Policy", () => {
  it("has no upgrade-insecure-requests for an http origin", async () => {
    expect(await directivesFor([HTTP_ORIGIN])).not.toContain(UPGRADE);
  });

  it("has upgrade-insecure-requests when every origin is https", async () => {
    expect(await directivesFor([HTTPS_ORIGIN])).toContain(UPGRADE);
    expect(await directivesFor([HTTPS_ORIGIN, HTTPS_ORIGIN_OTHER])).toContain(UPGRADE);
  });

  it("has no upgrade-insecure-requests for a mixed origin list", async () => {
    expect(await directivesFor([HTTPS_ORIGIN, HTTP_ORIGIN])).not.toContain(UPGRADE);
  });

  it("keeps every other helmet default of the policy", async () => {
    const http = await directivesFor([HTTP_ORIGIN]);
    const https = await directivesFor([HTTPS_ORIGIN]);
    expect(https.filter((directive) => directive !== UPGRADE)).toEqual(http);
    expect(http).toContain("default-src 'self'");
    expect(http).toContain("script-src 'self'");
    expect(http).toContain("object-src 'none'");
  });

  it("keeps the other helmet headers for an http origin", async () => {
    server = createTestServer({ config: { publicOrigins: [HTTP_ORIGIN] } });
    const response = await server.app.inject({ method: "GET", url: "/api/health" });
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBeDefined();
    expect(response.headers["referrer-policy"]).toBeDefined();
  });
});

describe("allOriginsSecure and createHelmetOptions", () => {
  it("needs at least one origin, and every origin on https", () => {
    expect(allOriginsSecure([])).toBe(false);
    expect(allOriginsSecure([HTTPS_ORIGIN])).toBe(true);
    expect(allOriginsSecure([HTTPS_ORIGIN, HTTP_ORIGIN])).toBe(false);
    expect(allOriginsSecure(["http://localhost:5173"])).toBe(false);
  });

  it("leaves the helmet defaults alone for https origins", () => {
    expect(createHelmetOptions([HTTPS_ORIGIN])).toEqual({});
  });
});

const ANALYTICS_ORIGIN = "https://analytics.example.org";

async function analyticsDirectives(
  origins: readonly string[],
  analyticsOrigin?: string,
): Promise<readonly string[]> {
  await server?.close();
  server = createTestServer({
    config: {
      publicOrigins: origins,
      ...(analyticsOrigin === undefined
        ? {}
        : {
            analytics: {
              provider: "umami",
              scriptUrl: `${analyticsOrigin}/script.js`,
              websiteId: "123e4567-e89b-42d3-a456-426614174000",
              origin: analyticsOrigin,
            },
          }),
    },
  });
  const response = await server.app.inject({ method: "GET", url: "/api/health" });
  return String(response.headers["content-security-policy"])
    .split(";")
    .map((directive) => directive.trim());
}

describe("Content Security Policy with analytics", () => {
  it("AN-03 is exactly today's policy with analytics off", async () => {
    expect(createHelmetOptions([HTTPS_ORIGIN])).toEqual({});
    expect(createHelmetOptions([HTTP_ORIGIN], undefined)).toEqual(
      createHelmetOptions([HTTP_ORIGIN]),
    );
    const off = await analyticsDirectives([HTTPS_ORIGIN]);
    expect(off).toContain("script-src 'self'");
    expect(off.some((directive) => directive.startsWith("connect-src"))).toBe(false);
    expect(off.join(" ")).not.toContain(ANALYTICS_ORIGIN);
  });

  it("AN-03 adds the origin to script-src and connect-src, and nowhere else", async () => {
    const off = await analyticsDirectives([HTTPS_ORIGIN]);
    const on = await analyticsDirectives([HTTPS_ORIGIN], ANALYTICS_ORIGIN);
    expect(on).toContain(`script-src 'self' ${ANALYTICS_ORIGIN}`);
    expect(on).toContain(`connect-src 'self' ${ANALYTICS_ORIGIN}`);
    const rest = (directives: readonly string[]): readonly string[] =>
      directives.filter(
        (directive) => !directive.startsWith("script-src") && !directive.startsWith("connect-src"),
      );
    expect(rest(on)).toEqual(rest(off));
  });

  it("AN-03 keeps Cross-Origin-Resource-Policy same-origin with analytics off", async () => {
    await analyticsDirectives([HTTPS_ORIGIN]);
    const response = await server?.app.inject({ method: "GET", url: "/api/health" });
    expect(response?.headers["cross-origin-resource-policy"]).toBe("same-origin");
  });

  it("AN-03 sets Cross-Origin-Resource-Policy same-site with analytics on, for the replay player", async () => {
    await analyticsDirectives([HTTPS_ORIGIN], ANALYTICS_ORIGIN);
    const response = await server?.app.inject({ method: "GET", url: "/api/health" });
    expect(response?.headers["cross-origin-resource-policy"]).toBe("same-site");
    expect(response?.headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(response?.headers["x-frame-options"]).toBe("SAMEORIGIN");
  });

  it("AN-03 keeps upgrade-insecure-requests with analytics on, the same as without", async () => {
    expect(await analyticsDirectives([HTTPS_ORIGIN], ANALYTICS_ORIGIN)).toContain(UPGRADE);
    expect(await analyticsDirectives([HTTP_ORIGIN], ANALYTICS_ORIGIN)).not.toContain(UPGRADE);
    expect(await analyticsDirectives([HTTPS_ORIGIN, HTTP_ORIGIN], ANALYTICS_ORIGIN)).not.toContain(
      UPGRADE,
    );
  });

  it("AN-03 never allows unsafe-inline or unsafe-eval, with analytics on", async () => {
    const on = await analyticsDirectives([HTTPS_ORIGIN], ANALYTICS_ORIGIN);
    const scripts = on.filter((directive) =>
      /^(?:script-src|connect-src|default-src)\b/.test(directive),
    );
    expect(scripts.join(";")).not.toContain("unsafe-");
    expect(on.join(";")).not.toContain("unsafe-eval");
    expect(on).toContain("default-src 'self'");
    expect(on).toContain("object-src 'none'");
  });
});
