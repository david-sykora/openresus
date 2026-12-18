import { rotateAboutAxis, scaleVector } from "./heart-vector.js";
import { addPulse } from "./pulse-shape.js";

import type { BeatTemplate, TemplatePulse } from "./beat-template.js";
import type { HeartVector } from "./heart-vector.js";
import type { PulseGeometry } from "./pulse-shape.js";
import type { SampleGrid } from "./sample-grid.js";
import type { VectorBuffer } from "./vector-buffer.js";

/** Milliseconds in a minute. */
const MS_PER_MINUTE = 60_000;

/** Beat interval to which the millisecond times of `qrsEnd` pulses refer, in milliseconds. */
const REFERENCE_INTERVAL_MS = 1000;

/** Shortest and longest stretch of the repolarisation times (the QT interval follows the cube root of the beat interval, within limits). */
const MIN_QT_SCALE = 0.6;
const MAX_QT_SCALE = 1.2;

/**
 * The fixed axis of the polymorphic twist (VW-04): the unit vector between inferior and
 * anterior. A turn about it changes every lead, the chest leads V1 to V3 included, which see
 * almost only the z part of the heart vector and would not twist about the z axis.
 */
export const TWIST_AXIS: HeartVector = { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 };

/** Rotation of the heart vector of a beat about {@link TWIST_AXIS}, for rhythms whose direction changes from beat to beat (see `rotateAboutAxis`). */
export interface AxisTurn {
  /** Rotation about the twist axis in degrees. */
  readonly angleDeg: number;
}

/** Which part of a beat is drawn. */
export type BeatPart = "whole" | "atrial";

/** One beat to draw: where it lies, what it looks like and how big it is. */
export interface BeatDrawing {
  /** Session time of the QRS onset (or of the P wave for a beat without QRS) in milliseconds. */
  readonly atMs: number;
  /** Session time of the P wave onset in milliseconds; absent when the beat has no P wave. */
  readonly pWaveAtMs?: number;
  /** QRS duration in milliseconds; 0 for a P wave without QRS. */
  readonly qrsMs: number;
  /** The morphology. */
  readonly template: BeatTemplate;
  /** Beat interval in milliseconds, which sets the QT stretch and hides pulses that disappear in a fast rhythm. */
  readonly intervalMs: number;
  /** Factor of all magnitudes (the rhythm's amplitude in millivolts divided by the 1 mV reference). */
  readonly scale: number;
  /** Rotation of the heart vector of the ventricular part; none when absent. */
  readonly axisTurn?: AxisTurn;
  /** Whether the whole beat or only its atrial part (the P wave) is drawn. */
  readonly part: BeatPart;
}

/**
 * Stretch of the repolarisation times for a beat interval: the QT interval
 * follows the cube root of the interval (a textbook-typical correction),
 * limited so extreme rates keep a visible T wave.
 *
 * @param intervalMs - Beat interval in milliseconds.
 * @returns The stretch factor, 1 at one second.
 */
export function qtScale(intervalMs: number): number {
  const stretch = Math.cbrt(intervalMs / REFERENCE_INTERVAL_MS);
  return Math.min(MAX_QT_SCALE, Math.max(MIN_QT_SCALE, stretch));
}

function geometryOf(pulse: TemplatePulse, drawing: BeatDrawing): PulseGeometry | undefined {
  switch (pulse.anchor) {
    case "pOnset":
      return drawing.pWaveAtMs === undefined
        ? undefined
        : {
            centreMs: drawing.pWaveAtMs + pulse.centre,
            riseMs: pulse.rise,
            fallMs: pulse.fall,
          };
    case "qrsOnset":
      return drawing.qrsMs === 0
        ? undefined
        : {
            centreMs: drawing.atMs + pulse.centre * drawing.qrsMs,
            riseMs: pulse.rise * drawing.qrsMs,
            fallMs: pulse.fall * drawing.qrsMs,
          };
    case "qrsEnd": {
      if (drawing.qrsMs === 0) {
        return undefined;
      }
      const stretch = qtScale(drawing.intervalMs);
      return {
        centreMs: drawing.atMs + drawing.qrsMs + pulse.centre * stretch,
        riseMs: pulse.rise * stretch,
        fallMs: pulse.fall * stretch,
      };
    }
  }
}

function isDrawn(pulse: TemplatePulse, drawing: BeatDrawing): boolean {
  if (drawing.part === "atrial" && pulse.wave !== "p") {
    return false;
  }
  return pulse.maxRateBpm === undefined || MS_PER_MINUTE / drawing.intervalMs <= pulse.maxRateBpm;
}

function vectorOf(pulse: TemplatePulse, drawing: BeatDrawing): HeartVector {
  const turn = drawing.axisTurn;
  const direction =
    turn === undefined || pulse.wave === "p"
      ? pulse.vector
      : rotateAboutAxis(pulse.vector, TWIST_AXIS, turn.angleDeg);
  return scaleVector(direction, drawing.scale);
}

/** A pulse of a beat as it is drawn: its template pulse, its position and its vector (rotated and scaled for the beat). */
export interface DrawnPulse {
  /** The pulse of the template. */
  readonly pulse: TemplatePulse;
  /** Where the pulse lies in session time. */
  readonly geometry: PulseGeometry;
  /** The vector of the pulse in millivolts. */
  readonly vector: HeartVector;
}

/**
 * The pulses of a beat that {@link drawBeat} draws, with the geometry and vector it gives them
 * (the ACS layers change the QRS pulses of a beat).
 *
 * @param drawing - The beat.
 * @returns The pulses in template order.
 */
export function drawnPulses(drawing: BeatDrawing): readonly DrawnPulse[] {
  return drawing.template.pulses.flatMap((pulse) => {
    const geometry = geometryOf(pulse, drawing);
    return geometry !== undefined && isDrawn(pulse, drawing)
      ? [{ pulse, geometry, vector: vectorOf(pulse, drawing) }]
      : [];
  });
}

/**
 * Adds one beat to the heart vector over a window.
 *
 * @param buffer - The heart vector over the window; the beat is added to it.
 * @param grid - Times of the samples.
 * @param drawing - The beat.
 */
export function drawBeat(buffer: VectorBuffer, grid: SampleGrid, drawing: BeatDrawing): void {
  for (const pulse of drawing.template.pulses) {
    const geometry = geometryOf(pulse, drawing);
    if (geometry !== undefined && isDrawn(pulse, drawing)) {
      addPulse(buffer, grid, geometry, vectorOf(pulse, drawing));
    }
  }
}
