import { describe, expect, it } from "vitest";

import { INSTRUCTOR_TOKEN_LENGTH, InstructorTokenSchema } from "@openresus/protocol";

import {
  generateInstructorToken,
  hashInstructorToken,
  INSTRUCTOR_TOKEN_BYTES,
  verifyInstructorToken,
} from "./instructor-token.js";
import { createSequenceRandom } from "./sequence-random.test-support.js";

const EMPTY_STRING_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
const ABC_SHA256 = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

describe("generateInstructorToken", () => {
  it("asks for 32 random bytes", () => {
    const requested: number[] = [];
    generateInstructorToken({
      int: (): number => 0,
      bytes: (length: number): Uint8Array => {
        requested.push(length);
        return new Uint8Array(length);
      },
      uuid: (): string => "",
    });
    expect(INSTRUCTOR_TOKEN_BYTES).toBe(32);
    expect(requested).toEqual([32]);
  });

  it("encodes the bytes as unpadded base64url of 43 characters", () => {
    const token = generateInstructorToken(createSequenceRandom());
    expect(token).toHaveLength(INSTRUCTOR_TOKEN_LENGTH);
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/u);
    expect(InstructorTokenSchema.safeParse(token).success).toBe(true);
  });

  it("decodes back to the random bytes", () => {
    const random = createSequenceRandom();
    const expected = createSequenceRandom().bytes(32);
    const token = generateInstructorToken(random);
    expect([...Buffer.from(token, "base64url")]).toEqual([...expected]);
  });

  it("encodes the extreme byte values with the url-safe alphabet", () => {
    const token = generateInstructorToken({
      int: (): number => 0,
      bytes: (length: number): Uint8Array => new Uint8Array(length).fill(0xff),
      uuid: (): string => "",
    });
    expect(token).toBe("_".repeat(42) + "8");
  });

  it("gives different tokens for different random bytes", () => {
    const random = createSequenceRandom();
    expect(generateInstructorToken(random)).not.toBe(generateInstructorToken(random));
  });

  it("rejects a random source that returns the wrong number of bytes", () => {
    expect(() =>
      generateInstructorToken({
        int: (): number => 0,
        bytes: (): Uint8Array => new Uint8Array(31),
        uuid: (): string => "",
      }),
    ).toThrow();
  });
});

describe("hashInstructorToken", () => {
  it("is SHA-256 in lower case hexadecimal (known answers)", () => {
    expect(hashInstructorToken("")).toBe(EMPTY_STRING_SHA256);
    expect(hashInstructorToken("abc")).toBe(ABC_SHA256);
  });

  it("gives 64 hexadecimal characters that do not contain the token", () => {
    const token = generateInstructorToken(createSequenceRandom());
    const hash = hashInstructorToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/u);
    expect(hash).not.toContain(token);
  });

  it("is deterministic and differs between tokens", () => {
    expect(hashInstructorToken("one")).toBe(hashInstructorToken("one"));
    expect(hashInstructorToken("one")).not.toBe(hashInstructorToken("two"));
  });
});

describe("verifyInstructorToken", () => {
  const token = generateInstructorToken(createSequenceRandom());
  const hash = hashInstructorToken(token);

  it("accepts the token the hash was made from", () => {
    expect(verifyInstructorToken(token, hash)).toBe(true);
  });

  it("rejects another token", () => {
    const random = createSequenceRandom();
    random.bytes(32);
    const other = generateInstructorToken(random);
    expect(other).not.toBe(token);
    expect(verifyInstructorToken(other, hash)).toBe(false);
    expect(verifyInstructorToken("", hash)).toBe(false);
  });

  it("rejects the hash offered as the token", () => {
    expect(verifyInstructorToken(hash, hash)).toBe(false);
  });

  it("rejects a stored value that is not a SHA-256 digest without throwing", () => {
    expect(verifyInstructorToken(token, "")).toBe(false);
    expect(verifyInstructorToken(token, "not hexadecimal")).toBe(false);
    expect(verifyInstructorToken(token, hash.slice(0, 62))).toBe(false);
    expect(verifyInstructorToken(token, `${hash}00`)).toBe(false);
  });

  it("accepts upper case hexadecimal in the stored hash", () => {
    expect(verifyInstructorToken(token, hash.toUpperCase())).toBe(true);
  });

  it("compares whole digests, so a one character difference is rejected", () => {
    expect(verifyInstructorToken("abc", ABC_SHA256)).toBe(true);
    expect(verifyInstructorToken("abd", ABC_SHA256)).toBe(false);
  });
});
