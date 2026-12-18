/**
 * Whether two values are the same picture: they have the same data. The views of the screen are
 * plain data (strings, numbers, booleans and nested objects), so equal data draws equal elements.
 *
 * @param left - A view.
 * @param right - Another view.
 * @returns `true` when both have the same data.
 */
export function samePicture(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * The items of `next`, where an item that shows the same picture as the item at its place in
 * `previous` is that previous item itself. A keyed list (`<For>`) keeps the elements of an item it
 * has seen before, so only the items whose picture changed are drawn again.
 *
 * @param previous - The items of the last draw; none for the first draw.
 * @param next - The items to draw now.
 * @param same - Whether two items show the same picture.
 * @returns The items to draw, in the order of `next`.
 */
export function reuseUnchanged<TItem>(
  previous: readonly TItem[] | undefined,
  next: readonly TItem[],
  same: (left: TItem, right: TItem) => boolean,
): readonly TItem[] {
  return next.map((item, index) => {
    const before = previous?.at(index);
    return before !== undefined && same(before, item) ? before : item;
  });
}
