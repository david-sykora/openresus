/**
 * Index of the first `true` entry.
 *
 * @param enabled - For each row whether it can be highlighted.
 * @returns The index, or -1 when no row is enabled.
 */
export function firstEnabledIndex(enabled: readonly boolean[]): number {
  return enabled.indexOf(true);
}

function stepOnce(
  enabled: readonly boolean[],
  from: number,
  direction: 1 | -1,
  wrap: boolean,
): number {
  const count = enabled.length;
  for (let offset = 1; offset <= count; offset += 1) {
    const raw = from + direction * offset;
    if (!wrap && (raw < 0 || raw >= count)) {
      return from;
    }
    const index = ((raw % count) + count) % count;
    if (enabled.at(index) === true) {
      return index;
    }
  }
  return from;
}

/**
 * Moves a highlight over enabled rows only. A list that does not wrap stops at
 * its first and last enabled row; a list that wraps continues at the other end.
 *
 * @param enabled - For each row whether it can be highlighted.
 * @param from - Current index.
 * @param delta - Number of detents; negative moves up.
 * @param wrap - Whether the list wraps around.
 * @returns The new index.
 */
export function moveIndex(
  enabled: readonly boolean[],
  from: number,
  delta: number,
  wrap: boolean,
): number {
  const direction = delta < 0 ? -1 : 1;
  let index = from;
  for (let step = 0; step < Math.abs(delta); step += 1) {
    const next = stepOnce(enabled, index, direction, wrap);
    if (next === index) {
      break;
    }
    index = next;
  }
  return index;
}
