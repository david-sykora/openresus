import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  ClientIdSchema,
  DeviceIdSchema,
  DeviceInstanceIdSchema,
  INSTRUCTOR_TOKEN_LENGTH,
  InstructorTokenSchema,
  PROTOCOL_VERSION,
  ProtocolVersionSchema,
  SESSION_CODE_ALPHABET,
  SESSION_CODE_LENGTH,
  SessionCodeSchema,
  SessionIdSchema,
  SessionTimeMsSchema,
} from "./identifiers.js";

import type { SessionId } from "./identifiers.js";

const UUID = "123e4567-e89b-42d3-a456-426614174000";
const TOKEN = "A".repeat(INSTRUCTOR_TOKEN_LENGTH);

function takesSessionId(id: SessionId): string {
  return id;
}

describe("PROTOCOL_VERSION and ProtocolVersionSchema", () => {
  it("PROTOCOL_VERSION is the integer 31", () => {
    expect(PROTOCOL_VERSION).toBe(31);
  });

  it("ProtocolVersionSchema accepts the current version and any positive integer", () => {
    expect(ProtocolVersionSchema.safeParse(PROTOCOL_VERSION).success).toBe(true);
    expect(ProtocolVersionSchema.safeParse(2).success).toBe(true);
  });

  it.each([0, -1, 1.5, Number.NaN, "1", null, undefined])(
    "ProtocolVersionSchema rejects %s",
    (value) => {
      expect(ProtocolVersionSchema.safeParse(value).success).toBe(false);
    },
  );
});

describe("DeviceIdSchema", () => {
  it("accepts monitor-l15", () => {
    expect(DeviceIdSchema.parse("monitor-l15")).toBe("monitor-l15");
  });

  it("CP-01 accepts monitor-c3", () => {
    expect(DeviceIdSchema.parse("monitor-c3")).toBe("monitor-c3");
  });

  it("PR-01 accepts monitor-b8", () => {
    expect(DeviceIdSchema.parse("monitor-b8")).toBe("monitor-b8");
  });

  it("PR-01 accepts monitor-d3", () => {
    expect(DeviceIdSchema.parse("monitor-d3")).toBe("monitor-d3");
  });

  it("accepts monitor-g1 as the fifth model, after monitor-d3", () => {
    expect(DeviceIdSchema.parse("monitor-g1")).toBe("monitor-g1");
    expect(DeviceIdSchema.options.indexOf("monitor-g1")).toBe(
      DeviceIdSchema.options.indexOf("monitor-d3") + 1,
    );
  });

  it("lists exactly the five models", () => {
    expect(DeviceIdSchema.options).toEqual([
      "monitor-l15",
      "monitor-c3",
      "monitor-b8",
      "monitor-d3",
      "monitor-g1",
    ]);
  });

  it.each(["monitor-x9", "Monitor-L15", "", 1, null])("rejects %s", (value) => {
    expect(DeviceIdSchema.safeParse(value).success).toBe(false);
  });
});

describe.each([
  ["SessionIdSchema", SessionIdSchema],
  ["DeviceInstanceIdSchema", DeviceInstanceIdSchema],
  ["ClientIdSchema", ClientIdSchema],
])("%s", (_name, schema) => {
  it("accepts a UUID", () => {
    expect(schema.parse(UUID)).toBe(UUID);
  });

  it.each(["", "not-a-uuid", UUID.slice(1), `${UUID}0`, UUID.replaceAll("-", ""), 42, null])(
    "rejects %s",
    (value) => {
      expect(schema.safeParse(value).success).toBe(false);
    },
  );
});

describe("branded identifiers", () => {
  it("a parsed identifier is usable where its branded type is required", () => {
    expect(takesSessionId(SessionIdSchema.parse(UUID))).toBe(UUID);
  });

  it("a plain string is not assignable to a branded type", () => {
    // @ts-expect-error -- the brand makes an unvalidated string unusable as a SessionId
    expect(takesSessionId(UUID)).toBe(UUID);
  });
});

describe("SessionCodeSchema", () => {
  it("the alphabet has 31 characters and no 0, O, 1, I, L", () => {
    expect(SESSION_CODE_ALPHABET).toHaveLength(31);
    for (const excluded of ["0", "O", "1", "I", "L"]) {
      expect(SESSION_CODE_ALPHABET).not.toContain(excluded);
    }
  });

  it("accepts every alphabet character in every position", () => {
    for (const character of SESSION_CODE_ALPHABET) {
      expect(SessionCodeSchema.safeParse(character.repeat(SESSION_CODE_LENGTH)).success).toBe(true);
    }
  });

  it("accepts a typical code", () => {
    expect(SessionCodeSchema.parse("K7M2QX")).toBe("K7M2QX");
  });

  it("length boundaries: 5 rejected, 6 accepted, 7 rejected", () => {
    expect(SessionCodeSchema.safeParse("ABCDE").success).toBe(false);
    expect(SessionCodeSchema.safeParse("ABCDEF").success).toBe(true);
    expect(SessionCodeSchema.safeParse("ABCDEFG").success).toBe(false);
  });

  it("accepts lower case and mixed case and parses to upper case", () => {
    expect(SessionCodeSchema.parse("ab3k9q")).toBe("AB3K9Q");
    expect(SessionCodeSchema.parse("aB3k9Q")).toBe("AB3K9Q");
    expect(SessionCodeSchema.parse("abcdef")).toBe("ABCDEF");
  });

  it("accepts every lower case letter of the alphabet", () => {
    for (const character of SESSION_CODE_ALPHABET.toLowerCase()) {
      expect(SessionCodeSchema.parse(character.repeat(SESSION_CODE_LENGTH))).toBe(
        character.toUpperCase().repeat(SESSION_CODE_LENGTH),
      );
    }
  });

  it.each([
    "abcde0",
    "abcdeo",
    "abcde1",
    "abcdei",
    "abcdel",
    "ABCDEo",
    "abcde ",
    "abc-ef",
    "abcde",
  ])("still rejects the lower case value %j", (value) => {
    expect(SessionCodeSchema.safeParse(value).success).toBe(false);
  });

  it("does not fold characters other than a-z into the alphabet", () => {
    expect(SessionCodeSchema.safeParse("\u017fBCDEF").success).toBe(false);
    expect(SessionCodeSchema.safeParse("\uff41BCDEF").success).toBe(false);
  });

  it("still counts length after folding: 7 lower case letters are rejected", () => {
    expect(SessionCodeSchema.safeParse("abcdefg").success).toBe(false);
  });

  it("encodes (serialises) an upper case code unchanged", () => {
    const code = SessionCodeSchema.parse("k7m2qx");
    expect(z.encode(SessionCodeSchema, code)).toBe("K7M2QX");
  });

  it.each(["ABCDE0", "ABCDEO", "ABCDE1", "ABCDEI", "ABCDEL", "ABCDE ", "ABC-EF", ""])(
    "rejects %j",
    (value) => {
      expect(SessionCodeSchema.safeParse(value).success).toBe(false);
    },
  );

  it("rejects a trailing newline and non-strings", () => {
    expect(SessionCodeSchema.safeParse("ABCDEF\n").success).toBe(false);
    expect(SessionCodeSchema.safeParse(123_456).success).toBe(false);
  });
});

describe("InstructorTokenSchema", () => {
  it("INSTRUCTOR_TOKEN_LENGTH is the length of 32 bytes in unpadded base64url", () => {
    expect(INSTRUCTOR_TOKEN_LENGTH).toBe(Math.ceil((32 * 8) / 6));
  });

  it("accepts the whole base64url alphabet", () => {
    const token = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_".slice(0, 43);

    expect(InstructorTokenSchema.safeParse(token).success).toBe(true);
    expect(InstructorTokenSchema.safeParse(`${"_-".repeat(21)}A`).success).toBe(true);
  });

  it("length boundaries: 42 rejected, 43 accepted, 44 rejected", () => {
    expect(InstructorTokenSchema.safeParse(TOKEN.slice(1)).success).toBe(false);
    expect(InstructorTokenSchema.parse(TOKEN)).toBe(TOKEN);
    expect(InstructorTokenSchema.safeParse(`${TOKEN}A`).success).toBe(false);
  });

  it.each([
    `${"A".repeat(42)}=`,
    `${"A".repeat(42)}+`,
    `${"A".repeat(42)}/`,
    `${"A".repeat(42)} `,
    "",
  ])("rejects characters outside base64url: %j", (value) => {
    expect(InstructorTokenSchema.safeParse(value).success).toBe(false);
  });

  it("rejects a trailing newline and non-strings", () => {
    expect(InstructorTokenSchema.safeParse(`${"A".repeat(42)}\n`).success).toBe(false);
    expect(InstructorTokenSchema.safeParse(null).success).toBe(false);
  });
});

describe("SessionTimeMsSchema", () => {
  it("accepts 0 and positive integers", () => {
    expect(SessionTimeMsSchema.parse(0)).toBe(0);
    expect(SessionTimeMsSchema.parse(1)).toBe(1);
    expect(SessionTimeMsSchema.parse(Number.MAX_SAFE_INTEGER)).toBe(Number.MAX_SAFE_INTEGER);
  });

  it.each([
    -1,
    -0.5,
    0.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
    "0",
    null,
  ])("rejects %s", (value) => {
    expect(SessionTimeMsSchema.safeParse(value).success).toBe(false);
  });
});
