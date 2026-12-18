import { encode } from "uqr";

/** One dark module of a QR symbol, in module coordinates. */
export interface QrCell {
  /** Column, starting at 0. */
  readonly x: number;
  /** Row, starting at 0. */
  readonly y: number;
}

/** A QR symbol as dark modules, ready to draw as SVG rectangles. */
export interface QrMatrix {
  /** Width and height in modules, including the quiet zone. */
  readonly size: number;
  /** Dark modules. Light modules are the gaps. */
  readonly cells: readonly QrCell[];
}

function darkCells(matrix: readonly (readonly boolean[])[]): readonly QrCell[] {
  const cells: QrCell[] = [];
  let y = 0;
  for (const row of matrix) {
    let x = 0;
    for (const dark of row) {
      if (dark) {
        cells.push({ x, y });
      }
      x += 1;
    }
    y += 1;
  }
  return cells;
}

/**
 * Encodes `text` with a fixed mask and error correction so the symbol does not
 * change between runs.
 */
export function qrMatrix(text: string): QrMatrix {
  const code = encode(text, { ecc: "M", maskPattern: 0, border: 2 });
  return { size: code.size, cells: darkCells(code.data) };
}
