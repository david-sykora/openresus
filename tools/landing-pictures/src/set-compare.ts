import type { PictureInfo } from "./picture-check.js";

/** One line of a table of a set: name, size in pixels and bytes. */
export function describePicture(info: PictureInfo): string {
  return `${info.fileName}  ${String(info.width)} x ${String(info.height)}  ${String(info.bytes)} bytes`;
}

/**
 * Compares two runs of the tool: the same file names and the same dimensions. The bytes are
 * not compared; they differ by the pixel noise of the screenshots.
 *
 * @returns One line per difference; empty when the sets agree.
 */
export function compareSets(
  first: readonly PictureInfo[],
  second: readonly PictureInfo[],
): readonly string[] {
  const names = [...new Set([...first, ...second].map((info) => info.fileName))].sort();
  const lines: string[] = [];
  for (const name of names) {
    const a = first.find((info) => info.fileName === name);
    const b = second.find((info) => info.fileName === name);
    if (a === undefined || b === undefined) {
      lines.push(`${name} is only in the ${a === undefined ? "second" : "first"} set`);
    } else if (a.width !== b.width || a.height !== b.height) {
      lines.push(
        `${name} is ${String(a.width)} x ${String(a.height)} in the first set and ${String(b.width)} x ${String(b.height)} in the second`,
      );
    }
  }
  return lines;
}
