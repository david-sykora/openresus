import { describe, expect, it } from "vitest";
import { z } from "zod";

import { maxDifference } from "./pulse-fixtures.test-support.js";

/**
 * Test helper of the golden tests of the pleth and capnogram channels
 * (not exported from the package).
 */

/** The part of a query the golden tests look at. */
export interface GoldenQuery {
  /** Session time of the first sample in milliseconds. */
  readonly t0Ms: number;
}

/** What a golden test of one channel needs. */
export interface GoldenSuite<TInput extends GoldenQuery> {
  /** Name of the channel in the test names. */
  readonly channel: string;
  /** Schema of the query stored in a golden file. */
  readonly inputSchema: z.ZodType<TInput>;
  /** The channel's sampling function. */
  readonly sample: (input: TInput) => Float32Array;
  /** Largest difference of a sample from its snapshot. */
  readonly tolerance: number;
  /** Samples in every golden file. */
  readonly sampleCount: number;
  /** The names of the snapshots the channel must have, in any order. */
  readonly names: readonly string[];
  /** The snapshot used to check that a shifted window would be noticed (one with a live signal). */
  readonly shiftName: string;
  /** The contents of the golden files. */
  readonly files: readonly unknown[];
}

/**
 * Defines the golden tests of one channel: every named snapshot exists, every
 * snapshot is redrawn within the tolerance by the engine, and a shifted window
 * would be noticed.
 *
 * @param suite - The channel, its tolerance and its golden files.
 */
export function describeGoldens<TInput extends GoldenQuery>(suite: GoldenSuite<TInput>): void {
  const fileSchema = z.strictObject({
    name: z.string(),
    input: suite.inputSchema,
    samples: z.array(z.number()).length(suite.sampleCount),
  });
  const goldens = suite.files.map((file) => fileSchema.parse(file));

  describe(`golden snapshots of the ${suite.channel}`, () => {
    it(`has the snapshots ${suite.names.join(", ")}`, () => {
      expect(goldens.map((golden) => golden.name).sort()).toEqual([...suite.names].sort());
    });

    it.each(suite.names.map((name) => [name] as const))(
      `draws the snapshot %s within ${String(suite.tolerance)}`,
      (name) => {
        const golden = goldens.find((entry) => entry.name === name);
        expect(golden).toBeDefined();
        if (golden === undefined) {
          return;
        }

        const drawn = suite.sample(golden.input);

        expect(drawn).toHaveLength(suite.sampleCount);
        expect(maxDifference(drawn, golden.samples)).toBeLessThan(suite.tolerance);
      },
    );

    it("keeps every snapshot finite", () => {
      for (const golden of goldens) {
        expect(golden.samples.every((value) => Number.isFinite(value))).toBe(true);
      }
    });

    it("would notice a shift of the window by 20 ms", () => {
      const golden = goldens.find((entry) => entry.name === suite.shiftName);
      expect(golden).toBeDefined();
      if (golden === undefined) {
        return;
      }

      const shifted = suite.sample({ ...golden.input, t0Ms: golden.input.t0Ms + 20 });

      expect(maxDifference(shifted, golden.samples)).toBeGreaterThan(suite.tolerance);
    });
  });
}
