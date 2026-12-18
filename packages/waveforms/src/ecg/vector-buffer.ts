import { isLimbLead } from "./ecg-lead.js";
import { LEAD_VECTORS } from "./heart-vector.js";

import type { ChestLead, EcgLead } from "./ecg-lead.js";
import type { HeartVector } from "./heart-vector.js";

/**
 * The heart vector over a window of samples: one array per component, in
 * millivolts. Beats, continuous signals and the noise overlays are added to it
 * once; every lead is then a projection of it ({@link projectBuffer}).
 *
 * `chest` holds what one dipole cannot produce: a per-lead addition to a chest lead (the chest
 * corrections of the ACS layers, and the near-field term of the fibrillatory waves of
 * atrial fibrillation, ADR 0019). It has an entry only for a lead that has one, so a window
 * without a pathology or atrial fibrillation allocates nothing, and it never reaches a limb lead
 * ({@link addChestOffsets}).
 */
export interface VectorBuffer {
  /** Component to the patient's left. */
  readonly x: Float64Array;
  /** Component towards the feet. */
  readonly y: Float64Array;
  /** Component towards the front. */
  readonly z: Float64Array;
  /** Additions to single chest leads in millivolts; an entry exists only for a lead that has one. */
  readonly chest: Map<ChestLead, Float64Array>;
}

/**
 * A buffer of zeros.
 *
 * @param count - Number of samples.
 * @returns The buffer.
 */
export function createVectorBuffer(count: number): VectorBuffer {
  return {
    x: new Float64Array(count),
    y: new Float64Array(count),
    z: new Float64Array(count),
    chest: new Map(),
  };
}

function addScaled(target: Float64Array, first: number, shape: Float64Array, factor: number): void {
  if (factor === 0) {
    return;
  }
  const view = target.subarray(first, first + shape.length);
  view.set(view.map((current, offset) => current + factor * (shape.at(offset) ?? 0)));
}

/**
 * Adds a shape in the direction of a vector: sample `first + i` of every component grows by
 * the component of the vector times `shape[i]`. The shape is worked out once by the caller,
 * whatever the number of leads that read the buffer.
 *
 * @param buffer - The buffer; changed in place.
 * @param first - Index of the sample the shape starts at.
 * @param shape - Values of the shape (a pulse of height 1, or a signal in millivolts).
 * @param vector - Direction and size of the shape in millivolts per unit of the shape.
 */
export function addShape(
  buffer: VectorBuffer,
  first: number,
  shape: Float64Array,
  vector: HeartVector,
): void {
  addScaled(buffer.x, first, shape, vector.x);
  addScaled(buffer.y, first, shape, vector.y);
  addScaled(buffer.z, first, shape, vector.z);
}

/**
 * Adds a shape to one chest lead only: sample `first + i` of the lead grows by `factor` times
 * `shape[i]`. Nothing happens for a factor of 0, so a lead without a correction stays unallocated.
 *
 * @param buffer - The buffer; changed in place.
 * @param lead - The chest lead.
 * @param first - Index of the sample the shape starts at.
 * @param shape - Values of the shape.
 * @param factor - Millivolts per unit of the shape.
 */
export function addChestShape(
  buffer: VectorBuffer,
  lead: ChestLead,
  first: number,
  shape: Float64Array,
  factor: number,
): void {
  if (factor === 0) {
    return;
  }
  const existing = buffer.chest.get(lead);
  const target = existing ?? new Float64Array(buffer.x.length);
  if (existing === undefined) {
    buffer.chest.set(lead, target);
  }
  addScaled(target, first, shape, factor);
}

/**
 * The voltages of a lead: the dot product of the lead vector with the buffer at every sample.
 *
 * @param buffer - The buffer.
 * @param lead - The lead.
 * @returns A new array of samples in millivolts.
 */
export function projectBuffer(buffer: VectorBuffer, lead: EcgLead): Float64Array {
  // A destructured computed key is a typed lookup of the 12 keys, not an index into unknown data.
  const { [lead]: vector } = LEAD_VECTORS;
  return buffer.x.map(
    (x, index) =>
      vector.x * x + vector.y * (buffer.y.at(index) ?? 0) + vector.z * (buffer.z.at(index) ?? 0),
  );
}

/**
 * Adds the per-lead additions of the buffer to the samples of a lead. A limb lead is left alone,
 * so the identities of the limb leads hold whatever the buffer holds.
 *
 * @param signal - The samples of the lead from {@link projectBuffer}; changed in place.
 * @param buffer - The buffer.
 * @param lead - The lead of the samples.
 */
export function addChestOffsets(signal: Float64Array, buffer: VectorBuffer, lead: EcgLead): void {
  const offsets = isLimbLead(lead) ? undefined : buffer.chest.get(lead);
  if (offsets !== undefined) {
    signal.set(signal.map((value, index) => value + (offsets.at(index) ?? 0)));
  }
}

function mixChest(
  before: VectorBuffer,
  after: VectorBuffer,
  weights: Float64Array,
): Map<ChestLead, Float64Array> {
  const leads = new Set<ChestLead>([...before.chest.keys(), ...after.chest.keys()]);
  const zeros = new Float64Array(before.x.length);
  return new Map(
    [...leads].map((lead) => {
      const oldValues = before.chest.get(lead) ?? zeros;
      const newValues = after.chest.get(lead) ?? zeros;
      return [
        lead,
        oldValues.map((oldValue, index) => {
          const weight = weights.at(index) ?? 0;
          return (1 - weight) * oldValue + weight * (newValues.at(index) ?? 0);
        }),
      ];
    }),
  );
}

/**
 * A weighted mix of two buffers: sample `i` is `(1 - w[i]) * before + w[i] * after`.
 *
 * @param before - The buffer with the weight `1 - w`.
 * @param after - The buffer with the weight `w`.
 * @param weights - The weight of `after` per sample, between 0 and 1.
 * @returns A new buffer.
 */
export function blendBuffers(
  before: VectorBuffer,
  after: VectorBuffer,
  weights: Float64Array,
): VectorBuffer {
  const mix = (oldValues: Float64Array, newValues: Float64Array): Float64Array =>
    oldValues.map((oldValue, index) => {
      const weight = weights.at(index) ?? 0;
      return (1 - weight) * oldValue + weight * (newValues.at(index) ?? 0);
    });
  return {
    x: mix(before.x, after.x),
    y: mix(before.y, after.y),
    z: mix(before.z, after.z),
    chest: mixChest(before, after, weights),
  };
}
