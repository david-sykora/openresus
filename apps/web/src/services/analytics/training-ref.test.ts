import { describe, expect, it } from "vitest";

import {
  TRAINING_REF_LENGTH,
  TRAINING_REF_PREFIX,
  digestApiOf,
  trainingRefOf,
} from "./training-ref.js";

import type { DigestApi } from "./training-ref.js";

/** Web Crypto of the test process. */
const WEB_CRYPTO: DigestApi = globalThis.crypto.subtle;

describe("the training reference", () => {
  it("AE-05 is the first 16 lower-case hex characters of the SHA-256 of the prefix and the session id", async () => {
    // Computed outside the code under test: the SHA-256 of `openresus-training:` and the id, cut to 16 characters.
    expect(await trainingRefOf("0123456789abcdef0123456789abcdef", WEB_CRYPTO)).toBe(
      "2f60e43103d20ab2",
    );
    expect(await trainingRefOf("session-one", WEB_CRYPTO)).toBe("e10a36fe655fb58c");
    expect(await trainingRefOf("session-two", WEB_CRYPTO)).toBe("609fb0a69994fc6d");
    expect(TRAINING_REF_LENGTH).toBe(16);
    expect(TRAINING_REF_PREFIX).toBe("openresus-training:");
  });

  it("AE-05 differs for two sessions and does not contain the session id", async () => {
    const one = await trainingRefOf("session-one", WEB_CRYPTO);
    const two = await trainingRefOf("session-two", WEB_CRYPTO);
    expect(one).not.toBe(two);
    expect(one).toMatch(/^[0-9a-f]{16}$/u);
    expect(one).not.toContain("session");
  });

  it("AE-05 is left out without Web Crypto and nothing fails", async () => {
    expect(await trainingRefOf("session-one", undefined)).toBeUndefined();
    expect(digestApiOf({})).toBeUndefined();
    expect(digestApiOf({ crypto: {} })).toBeUndefined();
    expect(digestApiOf({ crypto: { subtle: {} } })).toBeUndefined();
    expect(digestApiOf({ crypto: null })).toBeUndefined();
    expect(digestApiOf(globalThis)).toBeDefined();
  });

  it("AE-05 is left out when the digest fails and nothing fails", async () => {
    const failing: DigestApi = { digest: () => Promise.reject(new Error("refused")) };
    expect(await trainingRefOf("session-one", failing)).toBeUndefined();
  });
});
