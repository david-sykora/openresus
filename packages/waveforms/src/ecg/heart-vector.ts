import type { EcgLead } from "./ecg-lead.js";

/**
 * The electrical activity of the heart at one moment as one 3-D vector in
 * millivolts: x points to the patient's left, y down to the feet (inferior), z
 * to the front (anterior). Every lead is a fixed projection of it
 * (`docs/architecture/twelve-lead.md` section 2, ADR 0016).
 */
export interface HeartVector {
  /** Component to the patient's left in millivolts. */
  readonly x: number;
  /** Component towards the feet (inferior) in millivolts. */
  readonly y: number;
  /** Component to the front (anterior) in millivolts. */
  readonly z: number;
}

/** Degrees in a half turn: converts degrees to radians. */
const HALF_TURN_DEG = 180;

/** Sine of 60 degrees: the y component of lead II (the Einthoven idealisation, exact and not rounded). */
const SIN_60 = Math.sqrt(3) / 2;

function radians(degrees: number): number {
  return (degrees * Math.PI) / HALF_TURN_DEG;
}

function combine(
  first: HeartVector,
  firstFactor: number,
  second: HeartVector,
  secondFactor: number,
): HeartVector {
  return {
    x: firstFactor * first.x + secondFactor * second.x,
    y: firstFactor * first.y + secondFactor * second.y,
    z: firstFactor * first.z + secondFactor * second.z,
  };
}

const LEAD_I: HeartVector = { x: 1, y: 0, z: 0 };

const LEAD_II: HeartVector = { x: 0.5, y: SIN_60, z: 0 };

/**
 * The fixed lead vectors: a lead voltage is the dot product of the heart vector
 * with the lead's vector. The limb leads keep the Einthoven idealisation (I along x,
 * II at 60 degrees; III, aVR, aVL and aVF are combinations of them, so I + III = II and
 * aVR + aVL + aVF = 0 hold in every sample). The chest leads are the rows of the Dower
 * forward matrix with the z sign turned to anterior.
 */
export const LEAD_VECTORS: Readonly<Record<EcgLead, HeartVector>> = {
  I: LEAD_I,
  II: LEAD_II,
  III: combine(LEAD_II, 1, LEAD_I, -1),
  aVR: combine(LEAD_I, -0.5, LEAD_II, -0.5),
  aVL: combine(LEAD_I, 1, LEAD_II, -0.5),
  aVF: combine(LEAD_II, 1, LEAD_I, -0.5),
  V1: { x: -0.515, y: 0.157, z: 0.917 },
  V2: { x: 0.044, y: 0.164, z: 1.387 },
  V3: { x: 0.882, y: 0.098, z: 1.277 },
  V4: { x: 1.213, y: 0.127, z: 0.601 },
  V5: { x: 1.125, y: 0.127, z: 0.086 },
  V6: { x: 0.831, y: 0.076, z: -0.23 },
};

/**
 * Voltage of a lead for a heart vector.
 *
 * @param vector - The heart vector in millivolts.
 * @param lead - The lead.
 * @returns The lead voltage in millivolts.
 */
export function projectOnLead(vector: HeartVector, lead: EcgLead): number {
  // A destructured computed key is a typed lookup of the 12 keys, not an index into unknown data.
  const { [lead]: leadVector } = LEAD_VECTORS;
  return leadVector.x * vector.x + leadVector.y * vector.y + leadVector.z * vector.z;
}

/**
 * The vector of a dipole given by its length and its two direction angles:
 * `x = m cos f`,
 * `y = m sin f`, `z = m sin h` for a length `m`, a frontal angle `f` (0 points to the
 * left, 90 to the feet) and a horizontal angle `h` (0 points to the left, 90 to the front).
 *
 * @param magnitudeMv - Length of the dipole in millivolts.
 * @param frontalDeg - Direction in the frontal plane in degrees.
 * @param horizontalDeg - Direction in the horizontal plane in degrees.
 * @returns The heart vector.
 */
export function vectorFromAngles(
  magnitudeMv: number,
  frontalDeg: number,
  horizontalDeg: number,
): HeartVector {
  return {
    x: magnitudeMv * Math.cos(radians(frontalDeg)),
    y: magnitudeMv * Math.sin(radians(frontalDeg)),
    z: magnitudeMv * Math.sin(radians(horizontalDeg)),
  };
}

/**
 * A vector moved away from its place without changing what lead II shows: the frontal part
 * is shifted along the direction perpendicular to lead II (at -30 degrees, towards the
 * positive side of lead I) and the anterior part is shifted along z, which lead II does not
 * see either. The projection of the result on lead II equals that of `base` exactly,
 * so a template can be re-tuned in the other eleven leads while its lead II stays.
 *
 * @param base - The vector to start from; the zero vector gives a pulse that lead II does not see.
 * @param frontalMv - Shift in the frontal plane in millivolts, positive towards lead I.
 * @param anteriorMv - Shift to the front in millivolts, negative to the back.
 * @returns The shifted vector.
 */
export function shiftOffLeadII(
  base: HeartVector,
  frontalMv: number,
  anteriorMv: number,
): HeartVector {
  return {
    x: base.x + SIN_60 * frontalMv,
    y: base.y - 0.5 * frontalMv,
    z: base.z + anteriorMv,
  };
}

/**
 * The vector along lead II that has a given projection on it: `(0.5, sin 60, 0)` times the
 * value, so lead II shows exactly `valueMv`. Together with {@link shiftOffLeadII} it writes a
 * pulse as "this much in lead II, this much elsewhere" (wide templates).
 *
 * @param valueMv - The lead II voltage of the pulse at its peak in millivolts.
 * @returns The vector.
 */
export function alongLeadII(valueMv: number): HeartVector {
  return { x: 0.5 * valueMv, y: SIN_60 * valueMv, z: 0 };
}

/** The zero vector, the base of a pulse that only exists in the leads other than II. */
export const ZERO_VECTOR: HeartVector = { x: 0, y: 0, z: 0 };

/**
 * A vector with all components multiplied by a factor.
 *
 * @param vector - The vector.
 * @param factor - The factor.
 * @returns The scaled vector.
 */
export function scaleVector(vector: HeartVector, factor: number): HeartVector {
  return { x: factor * vector.x, y: factor * vector.y, z: factor * vector.z };
}

/**
 * A vector rotated about an axis through the origin (Rodrigues' formula), the turn of the
 * polymorphic twist (VW-04): the length of the vector and its component along the axis
 * stay. A positive angle turns by the right-hand rule about the axis, so a turn about
 * `(0, 0, 1)` takes x (left) towards y (down), as the frontal angle of {@link vectorFromAngles}
 * runs.
 *
 * @param vector - The vector to turn.
 * @param axis - The direction of the axis; it is normalised, so it need not have length 1.
 * @param angleDeg - Rotation in degrees.
 * @returns The turned vector.
 * @throws {RangeError} When the axis is the zero vector.
 */
export function rotateAboutAxis(
  vector: HeartVector,
  axis: HeartVector,
  angleDeg: number,
): HeartVector {
  const length = Math.hypot(axis.x, axis.y, axis.z);
  if (!(length > 0)) {
    throw new RangeError("The axis of a rotation must not be the zero vector");
  }
  const unit = scaleVector(axis, 1 / length);
  const cosine = Math.cos(radians(angleDeg));
  const sine = Math.sin(radians(angleDeg));
  const along = unit.x * vector.x + unit.y * vector.y + unit.z * vector.z;
  const cross = {
    x: unit.y * vector.z - unit.z * vector.y,
    y: unit.z * vector.x - unit.x * vector.z,
    z: unit.x * vector.y - unit.y * vector.x,
  };
  return {
    x: cosine * vector.x + sine * cross.x + (1 - cosine) * along * unit.x,
    y: cosine * vector.y + sine * cross.y + (1 - cosine) * along * unit.y,
    z: cosine * vector.z + sine * cross.z + (1 - cosine) * along * unit.z,
  };
}
