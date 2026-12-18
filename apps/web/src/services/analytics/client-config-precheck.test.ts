import { describe, expect, it } from "vitest";

import { parseAnalytics } from "./analytics-chunk.js";
import { analyticsCandidate } from "./client-config-precheck.js";

const ANALYTICS = {
  provider: "umami",
  scriptUrl: "https://analytics.example.org/script.js",
  websiteId: "9b2a7a40-2f3e-4e7b-8a52-6f1c0c0d9e11",
};

describe("analyticsCandidate", () => {
  it("AN-04 gives the analytics member of a body that switches analytics on", () => {
    expect(analyticsCandidate({ analytics: ANALYTICS })).toEqual(ANALYTICS);
    const withRecorder = { ...ANALYTICS, recorderUrl: "http://analytics.example.org/recorder.js" };
    expect(analyticsCandidate({ analytics: withRecorder })).toEqual(withRecorder);
  });

  it.each([
    ["analytics off", { analytics: null }],
    ["no member", {}],
    ["an unknown member next to analytics", { analytics: ANALYTICS, other: 1 }],
    ["text", "on"],
    ["null", null],
    ["a list", [ANALYTICS]],
    ["analytics that is a list", { analytics: [ANALYTICS] }],
    ["another provider", { analytics: { ...ANALYTICS, provider: "other" } }],
    ["an unknown analytics member", { analytics: { ...ANALYTICS, token: "x" } }],
    ["no script address", { analytics: { ...ANALYTICS, scriptUrl: undefined } }],
    ["a script address that is no URL", { analytics: { ...ANALYTICS, scriptUrl: "script.js" } }],
    ["a script address on ftp", { analytics: { ...ANALYTICS, scriptUrl: "ftp://x.example/s.js" } }],
    ["a script address that is a number", { analytics: { ...ANALYTICS, scriptUrl: 3 } }],
    ["a website id that is no UUID", { analytics: { ...ANALYTICS, websiteId: "site" } }],
    ["a website id that is a number", { analytics: { ...ANALYTICS, websiteId: 7 } }],
    ["a recorder address that is no URL", { analytics: { ...ANALYTICS, recorderUrl: "r.js" } }],
  ])("AN-04 gives nothing for %s", (_label, body) => {
    expect(analyticsCandidate(body)).toBeUndefined();
  });
});

describe("parseAnalytics", () => {
  it("SE-01 accepts what the protocol schema accepts", () => {
    expect(parseAnalytics(ANALYTICS)).toEqual(ANALYTICS);
  });

  it.each([
    ["an unknown member", { ...ANALYTICS, token: "x" }],
    ["a script address on ftp", { ...ANALYTICS, scriptUrl: "ftp://x.example/s.js" }],
    ["text", "umami"],
    ["nothing", undefined],
  ])("SE-01 AN-04 rejects %s, so that nothing starts", (_label, candidate) => {
    expect(parseAnalytics(candidate)).toBeUndefined();
  });
});
