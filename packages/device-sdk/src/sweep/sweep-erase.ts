import type { EraseCommand, SweepConfig } from "./sweep-types.js";

function eraseColumns(config: SweepConfig, from: number, to: number): EraseCommand {
  const { x, y, height } = config.rect;
  return { kind: "erase", x: x + from, y, width: to - from, height };
}

/** Erases the whole rectangle. */
export function eraseAll(config: SweepConfig): EraseCommand {
  return eraseColumns(config, 0, config.rect.width);
}

/**
 * Erases the columns the span `startPx..endPx` covers. Both are positions of
 * the write point measured as distance travelled since the origin (not
 * wrapped); a span that crosses the right edge becomes two rectangles and a
 * span of a full width or more erases everything. The edges are the same
 * numbers a neighbouring span starts and ends with, so spans placed one after
 * another leave neither gaps nor overlaps.
 */
export function eraseSpan(
  config: SweepConfig,
  startPx: number,
  endPx: number,
): readonly EraseCommand[] {
  const { width } = config.rect;
  if (!(endPx > startPx)) {
    return [];
  }
  if (endPx - startPx >= width) {
    return [eraseAll(config)];
  }
  const lap = Math.floor(startPx / width);
  const from = Math.min(Math.max(startPx - lap * width, 0), width);
  const to = endPx - lap * width;
  if (to <= width) {
    return [eraseColumns(config, from, to)];
  }
  return [eraseColumns(config, from, width), eraseColumns(config, 0, to - width)];
}
