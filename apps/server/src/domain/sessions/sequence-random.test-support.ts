import type { SecureRandom } from "./secure-random.js";

const BYTE_RANGE = 256;
const INT_STEP = 7;
const BYTE_STEP = 31;
const UUID_PREFIX = "00000010-0000-4000-8000-";
const UUID_NUMBER_WIDTH = 12;

/** What {@link createSequenceRandom} replays. */
export interface SequenceRandomOptions {
  /**
   * Values `int` returns first, in order. When they run out (or when none are
   * given) `int` continues with a fixed, repeating pattern.
   */
  readonly ints?: readonly number[];
}

/**
 * A {@link SecureRandom} that is fully deterministic (tests only): `int` replays
 * the scripted values and then a fixed pattern, `bytes` and `uuid` follow a
 * counter. It is never used outside tests, so no secret depends on it.
 *
 * @param options - Scripted `int` values.
 * @returns A fresh generator.
 */
export function createSequenceRandom(options: SequenceRandomOptions = {}): SecureRandom {
  const scripted = [...(options.ints ?? [])];
  let intCalls = 0;
  let byteCalls = 0;
  let uuidCalls = 0;
  return {
    int: (maxExclusive: number): number => {
      const next = scripted.shift();
      if (next !== undefined) {
        return next;
      }
      intCalls += 1;
      return (intCalls * INT_STEP) % maxExclusive;
    },
    bytes: (length: number): Uint8Array => {
      byteCalls += 1;
      return Uint8Array.from(
        { length },
        (_value, index) => (byteCalls * BYTE_STEP + index * INT_STEP) % BYTE_RANGE,
      );
    },
    uuid: (): string => {
      uuidCalls += 1;
      return `${UUID_PREFIX}${String(uuidCalls).padStart(UUID_NUMBER_WIDTH, "0")}`;
    },
  };
}
