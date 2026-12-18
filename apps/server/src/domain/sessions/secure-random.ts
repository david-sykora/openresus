/**
 * Source of cryptographically secure randomness for session codes, instructor
 * tokens and identifiers (SE-02, SE-03). It is separate from the seeded `Rng`
 * of the kernel on purpose: an `Rng` is reproducible, a secret must not be.
 *
 * Production uses `systemSecureRandom` (`node:crypto`); tests inject a
 * scripted implementation so results are deterministic (TE-04).
 */
export interface SecureRandom {
  /**
   * Uniformly distributed integer in `[0, maxExclusive)`, without modulo bias.
   *
   * @param maxExclusive - Upper bound, a positive safe integer.
   * @returns The integer.
   */
  int(maxExclusive: number): number;

  /**
   * Random bytes.
   *
   * @param length - Number of bytes, a positive integer.
   * @returns A new array of `length` bytes.
   */
  bytes(length: number): Uint8Array;

  /**
   * A random (version 4) UUID in its canonical lower case form.
   *
   * @returns The UUID.
   */
  uuid(): string;
}
