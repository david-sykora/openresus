/** The value at `index` of a typed array, 0 outside it. */
export function valueAt(array: Uint8Array | Int32Array, index: number): number {
  return array.at(index) ?? 0;
}

/** Writes `value` at `index` of a typed array (a one-element `fill`, a native call without allocation). */
export function setValue(array: Uint8Array | Int32Array, index: number, value: number): void {
  array.fill(value, index, index + 1);
}
