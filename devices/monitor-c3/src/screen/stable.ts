/**
 * Keeps the objects of a list that did not change: an element equal to the one of the previous
 * list at the same position is replaced by that one, so that a consumer keyed by object (the
 * canvas of a curve field) is not rebuilt when only another element changed.
 *
 * @param previous - The previous list, or `undefined` the first time.
 * @param next - The new list of plain data.
 * @returns The new list with the unchanged elements of the previous one.
 */
export function stabilise<TItem>(
  previous: readonly TItem[] | undefined,
  next: readonly TItem[],
): readonly TItem[] {
  return next.map((item, index) => {
    const before = previous?.at(index);
    return before !== undefined && JSON.stringify(before) === JSON.stringify(item) ? before : item;
  });
}

/**
 * Whether two plain values hold the same data.
 *
 * @param left - A value.
 * @param right - Another value.
 * @returns `true` for equal JSON.
 */
export function sameData(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
