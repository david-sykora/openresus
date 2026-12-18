import { describe, expect, it } from "vitest";

import { SESSION_CODE_ALPHABET, SESSION_CODE_LENGTH } from "@openresus/protocol";

import { createSequenceRandom } from "./sequence-random.test-support.js";
import { generateSessionCode, MAX_CODE_ATTEMPTS } from "./session-code.js";

describe("generateSessionCode", () => {
  it("makes a code of exactly six characters", () => {
    const code = generateSessionCode(createSequenceRandom());
    expect(SESSION_CODE_LENGTH).toBe(6);
    expect(code).toHaveLength(6);
  });

  it("uses only characters of the code alphabet", () => {
    const random = createSequenceRandom();
    for (let attempt = 0; attempt < 200; attempt += 1) {
      for (const character of generateSessionCode(random)) {
        expect(SESSION_CODE_ALPHABET).toContain(character);
      }
    }
  });

  it("has an alphabet without the characters 0, O, 1, I and L", () => {
    for (const forbidden of ["0", "O", "1", "I", "L"]) {
      expect(SESSION_CODE_ALPHABET).not.toContain(forbidden);
    }
    expect(SESSION_CODE_ALPHABET).toHaveLength(31);
  });

  it("asks the random source for an index below the alphabet size, once per character", () => {
    const requested: number[] = [];
    generateSessionCode({
      int: (maxExclusive: number): number => {
        requested.push(maxExclusive);
        return 0;
      },
      bytes: (): Uint8Array => new Uint8Array(),
      uuid: (): string => "",
    });
    expect(requested).toEqual([31, 31, 31, 31, 31, 31]);
  });

  it("maps the first and the last alphabet index to the first and last character", () => {
    expect(generateSessionCode(createSequenceRandom({ ints: [0, 0, 0, 0, 0, 0] }))).toBe("AAAAAA");
    expect(generateSessionCode(createSequenceRandom({ ints: [30, 30, 30, 30, 30, 30] }))).toBe(
      "999999",
    );
  });

  it("builds the code from the drawn indexes in order", () => {
    expect(generateSessionCode(createSequenceRandom({ ints: [0, 1, 2, 3, 4, 5] }))).toBe("ABCDEF");
  });

  it("gives different codes for different draws", () => {
    const random = createSequenceRandom();
    expect(generateSessionCode(random)).not.toBe(generateSessionCode(random));
  });

  it("allows at most ten attempts to find a free code", () => {
    expect(MAX_CODE_ATTEMPTS).toBe(10);
  });
});
