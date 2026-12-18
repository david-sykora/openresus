/** Degrees of drag around the centre that make one detent (L15-CTL-050). */
export const DETENT_DEGREES = 30;

/**
 * Radius of the press area as a share of the dial radius. The specification
 * names "the dial centre" without a size, so this is a working default (OQ-201).
 */
export const DEFAULT_CENTRE_RATIO = 0.5;

const HALF_TURN_DEGREES = 180;
const FULL_TURN_DEGREES = 360;

/**
 * Angle of a vector in degrees, growing clockwise on the screen (the y axis
 * points down).
 *
 * @param dx - Horizontal offset from the centre.
 * @param dy - Vertical offset from the centre, positive downwards.
 * @returns The angle in degrees, from -180 to 180.
 */
export function angleOf(dx: number, dy: number): number {
  return (Math.atan2(dy, dx) * HALF_TURN_DEGREES) / Math.PI;
}

/**
 * The shortest signed turn from one angle to another, so a move across the
 * -180/180 boundary is a small turn and not a nearly full one.
 *
 * @param from - Start angle in degrees.
 * @param to - End angle in degrees.
 * @returns The turn in degrees, greater than -180 and at most 180; positive is clockwise.
 */
export function shortestTurn(from: number, to: number): number {
  let turn = (to - from) % FULL_TURN_DEGREES;
  if (turn > HALF_TURN_DEGREES) {
    turn -= FULL_TURN_DEGREES;
  } else if (turn <= -HALF_TURN_DEGREES) {
    turn += FULL_TURN_DEGREES;
  }
  return turn;
}

/**
 * Whether an offset from the centre lies within a radius.
 *
 * @param dx - Horizontal offset from the centre.
 * @param dy - Vertical offset from the centre.
 * @param radius - Radius of the area.
 * @returns True on and inside the circle.
 */
export function isWithinRadius(dx: number, dy: number, radius: number): boolean {
  return dx * dx + dy * dy <= radius * radius;
}

/** Turns the pointer angle of a drag into detents. */
export interface DragTracker {
  /** Starts a drag at the given pointer angle. */
  readonly begin: (angle: number) => void;
  /**
   * Moves the pointer to a new angle.
   *
   * @returns The whole detents completed by this move (0 when none); positive is clockwise.
   */
  readonly move: (angle: number) => number;
  /** Ends the drag and forgets the partial turn. */
  readonly end: () => void;
  /** Whether a drag is in progress. */
  readonly isActive: () => boolean;
}

/**
 * Creates a drag tracker: one detent per {@link DETENT_DEGREES} of turn. The
 * partial turn is kept between moves, and turning back reduces it.
 *
 * @returns A tracker with no drag in progress.
 */
export function createDragTracker(): DragTracker {
  let last: number | undefined;
  let accumulated = 0;
  return {
    begin: (angle: number): void => {
      last = angle;
      accumulated = 0;
    },
    move: (angle: number): number => {
      if (last === undefined) {
        return 0;
      }
      accumulated += shortestTurn(last, angle);
      last = angle;
      const detents = Math.trunc(accumulated / DETENT_DEGREES);
      accumulated -= detents * DETENT_DEGREES;
      return detents;
    },
    end: (): void => {
      last = undefined;
      accumulated = 0;
    },
    isActive: (): boolean => last !== undefined,
  };
}
