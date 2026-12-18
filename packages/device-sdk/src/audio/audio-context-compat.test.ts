import { describe, expect, it } from "vitest";

import type { AudioContextFactory } from "./web-audio-types.js";

/** Compile-time check: a real `AudioContext` can be returned by an `AudioContextFactory`. */
const browserFactory: AudioContextFactory = () => new AudioContext();

describe("AudioContextFactory", () => {
  it("accepts the browser AudioContext without a cast", () => {
    // The browser type is only checked by the compiler here; jsdom has no Web Audio, so it is not called.
    expect(typeof browserFactory).toBe("function");
  });
});
