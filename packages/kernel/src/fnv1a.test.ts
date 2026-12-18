import { describe, expect, it } from "vitest";

import { fnv1a32 } from "./fnv1a.js";

const REFERENCE_OFFSET_BASIS = 2_166_136_261;
const REFERENCE_PRIME = 16_777_619;

/** Textbook byte-wise FNV-1a, used as an independent reference. */
function referenceFnv1a(bytes: readonly number[]): number {
  let hash = REFERENCE_OFFSET_BASIS;
  for (const byte of bytes) {
    hash = Number(BigInt.asUintN(32, BigInt(hash ^ byte) * BigInt(REFERENCE_PRIME)));
  }
  return hash;
}

function bytesOf(word: number, text: string): number[] {
  const bytes = [word & 0xff, (word >>> 8) & 0xff, (word >>> 16) & 0xff, (word >>> 24) & 0xff];
  for (const unit of Array.from(text, (_, index) => text.charCodeAt(index))) {
    bytes.push(unit & 0xff, unit >>> 8);
  }
  return bytes;
}

describe("fnv1a32", () => {
  it("the reference implementation matches the published FNV-1a test vector", () => {
    // Published 32-bit FNV-1a vectors: "" -> 0x811c9dc5, "a" -> 0xe40c292c.
    expect(referenceFnv1a([])).toBe(0x81_1c_9d_c5);
    expect(referenceFnv1a([0x61])).toBe(0xe4_0c_29_2c);
  });

  it.each([
    [0, ""],
    [1, "a"],
    [42, "waveform:ecg"],
    [0xff_ff_ff_ff, "label"],
    [123_456_789, "ünïcode ✓"],
  ])("hashes seed %s and label %j like byte-wise FNV-1a", (word, text) => {
    expect(fnv1a32(word, text)).toBe(referenceFnv1a(bytesOf(word, text)));
  });

  it("returns an unsigned 32-bit integer", () => {
    for (const label of ["", "a", "b", "some longer label"]) {
      const hash = fnv1a32(7, label);

      expect(Number.isInteger(hash)).toBe(true);
      expect(hash).toBeGreaterThanOrEqual(0);
      expect(hash).toBeLessThan(2 ** 32);
    }
  });

  it("depends on both the integer and the text", () => {
    expect(fnv1a32(1, "a")).not.toBe(fnv1a32(2, "a"));
    expect(fnv1a32(1, "a")).not.toBe(fnv1a32(1, "b"));
  });
});
