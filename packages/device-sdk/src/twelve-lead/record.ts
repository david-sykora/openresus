import type { Rng } from "@openresus/kernel";
import { ReportIdSchema } from "@openresus/protocol";
import type { ReportId } from "@openresus/protocol";

const BYTE_COUNT = 16;
const BYTE_MAX = 255;
/** Index of the byte whose high nibble is the UUID version, and of the byte whose high bits are the variant. */
const VERSION_BYTE = 6;
const VARIANT_BYTE = 8;
/** UUID layout: how many bytes each group of the text form holds (8-4-4-4-12 hex digits). */
const GROUP_BYTES = [4, 2, 2, 2, 6] as const;

function hex(byte: number): string {
  return byte.toString(16).padStart(2, "0");
}

/** A random byte, with the version 4 bits and the variant bits (RFC 4122) set where the index asks for them. */
function byteAt(index: number, random: number): number {
  if (index === VERSION_BYTE) {
    return (random % 16) + 0x40;
  }
  return index === VARIANT_BYTE ? (random % 64) + 0x80 : random;
}

/**
 * A record id (TL-01): a UUID version 4 drawn from the device's injected `Rng`, so a seeded
 * device gets the same ids again and the id is a valid `reportId` of `twelveLeadAcquired`.
 *
 * @param rng - The device's random source.
 * @returns The id in the lower-case text form `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`.
 */
export function recordIdFrom(rng: Rng): ReportId {
  const digits = Array.from({ length: BYTE_COUNT }, (_unused, index) =>
    hex(byteAt(index, rng.int(0, BYTE_MAX))),
  );
  let offset = 0;
  const groups = GROUP_BYTES.map((length) => {
    const group = digits.slice(offset, offset + length).join("");
    offset += length;
    return group;
  });
  return ReportIdSchema.parse(groups.join("-"));
}
