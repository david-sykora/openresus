import { boundsOfPoints } from "./bounds.js";

import type { Bounds, Point } from "./bounds.js";

/** The parameters of an SVG elliptical arc command `A rx ry rotation large sweep x y`. */
export interface ArcSegment {
  readonly rx: number;
  readonly ry: number;
  readonly rotationDegrees: number;
  readonly largeArc: boolean;
  readonly sweep: boolean;
  readonly end: Point;
}

interface CentreArc {
  readonly centre: Point;
  readonly rx: number;
  readonly ry: number;
  readonly cosRotation: number;
  readonly sinRotation: number;
  readonly startAngle: number;
  readonly sweepAngle: number;
}

const FULL_TURN = 2 * Math.PI;

function vectorAngle(ux: number, uy: number, vx: number, vy: number): number {
  return Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
}

/** Converts endpoint parameters to centre parameters (SVG 1.1, implementation notes F.6.5). */
function toCentreArc(start: Point, arc: ArcSegment): CentreArc {
  const rotation = (arc.rotationDegrees * Math.PI) / 180;
  const cosRotation = Math.cos(rotation);
  const sinRotation = Math.sin(rotation);
  const halfDx = (start.x - arc.end.x) / 2;
  const halfDy = (start.y - arc.end.y) / 2;
  const x1 = cosRotation * halfDx + sinRotation * halfDy;
  const y1 = -sinRotation * halfDx + cosRotation * halfDy;

  const ratio = (x1 * x1) / (arc.rx * arc.rx) + (y1 * y1) / (arc.ry * arc.ry);
  const scale = ratio > 1 ? Math.sqrt(ratio) : 1;
  const rx = arc.rx * scale;
  const ry = arc.ry * scale;

  const numerator = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const denominator = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const sign = arc.largeArc === arc.sweep ? -1 : 1;
  const coefficient = sign * Math.sqrt(Math.max(0, numerator / denominator));
  const cx1 = (coefficient * rx * y1) / ry;
  const cy1 = (-coefficient * ry * x1) / rx;

  const ux = (x1 - cx1) / rx;
  const uy = (y1 - cy1) / ry;
  const vx = (-x1 - cx1) / rx;
  const vy = (-y1 - cy1) / ry;
  const rawSweep = vectorAngle(ux, uy, vx, vy);
  let sweepAngle = rawSweep;
  if (!arc.sweep && rawSweep > 0) {
    sweepAngle -= FULL_TURN;
  } else if (arc.sweep && rawSweep < 0) {
    sweepAngle += FULL_TURN;
  }
  return {
    centre: {
      x: cosRotation * cx1 - sinRotation * cy1 + (start.x + arc.end.x) / 2,
      y: sinRotation * cx1 + cosRotation * cy1 + (start.y + arc.end.y) / 2,
    },
    rx,
    ry,
    cosRotation,
    sinRotation,
    startAngle: Math.atan2(uy, ux),
    sweepAngle,
  };
}

function pointAt(arc: CentreArc, angle: number): Point {
  const px = arc.rx * Math.cos(angle);
  const py = arc.ry * Math.sin(angle);
  return {
    x: arc.centre.x + px * arc.cosRotation - py * arc.sinRotation,
    y: arc.centre.y + px * arc.sinRotation + py * arc.cosRotation,
  };
}

function isWithinSweep(arc: CentreArc, angle: number): boolean {
  const travelled = arc.sweepAngle >= 0 ? angle - arc.startAngle : arc.startAngle - angle;
  const normalised = ((travelled % FULL_TURN) + FULL_TURN) % FULL_TURN;
  return normalised <= Math.abs(arc.sweepAngle);
}

/** Angles at which the x or y coordinate of the full ellipse is extreme. */
function extremeAngles(arc: CentreArc): readonly number[] {
  const xAngle = Math.atan2(-arc.ry * arc.sinRotation, arc.rx * arc.cosRotation);
  const yAngle = Math.atan2(arc.ry * arc.cosRotation, arc.rx * arc.sinRotation);
  return [xAngle, xAngle + Math.PI, yAngle, yAngle + Math.PI];
}

/**
 * Exact bounding box of an elliptical arc from `start` (the end point of the previous
 * path command) to `arc.end`. Zero radii make the arc a straight line, as in SVG.
 */
export function arcBounds(start: Point, arc: ArcSegment): Bounds {
  const rx = Math.abs(arc.rx);
  const ry = Math.abs(arc.ry);
  const isLine = rx === 0 || ry === 0 || (start.x === arc.end.x && start.y === arc.end.y);
  if (isLine) {
    return boundsOfPoints(start, [arc.end]);
  }
  const centreArc = toCentreArc(start, { ...arc, rx, ry });
  const extremes = extremeAngles(centreArc)
    .filter((angle) => isWithinSweep(centreArc, angle))
    .map((angle) => pointAt(centreArc, angle));
  return boundsOfPoints(start, [arc.end, ...extremes]);
}
