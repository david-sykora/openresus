/**
 * A reader of the advance widths of a TrueType file (the tables `head`, `hhea`, `hmtx` and the
 * format 4 subtable of `cmap`) and of the single substitutions of a GSUB feature (lookup type 1,
 * also behind an extension lookup, type 7), for the test that checks the width tables of the screen
 * against the bundled faces. Only tests import it (TE-14).
 */

/** The GSUB features the screen sets (B8-SCR-114): proportional figures and stylistic set 4. */
export type FeatureTag = "pnum" | "ss04";

/** The advance of each character of a face in thousandths of the em, by code point. */
export type AdvanceMap = ReadonlyMap<number, number>;

/** One table of the file: where it starts. */
function tableOffset(view: DataView, tag: string): number {
  const count = view.getUint16(4);
  for (let index = 0; index < count; index += 1) {
    const entry = 12 + index * 16;
    const name = String.fromCharCode(
      view.getUint8(entry),
      view.getUint8(entry + 1),
      view.getUint8(entry + 2),
      view.getUint8(entry + 3),
    );
    if (name === tag) {
      return view.getUint32(entry + 8);
    }
  }
  throw new Error(`The font has no table ${tag}`);
}

/** The offset of the format 4 `cmap` subtable for the basic multilingual plane. */
function cmapSubtable(view: DataView): number {
  const cmap = tableOffset(view, "cmap");
  const count = view.getUint16(cmap + 2);
  for (let index = 0; index < count; index += 1) {
    const platform = view.getUint16(cmap + 4 + 8 * index);
    const offset = cmap + view.getUint32(cmap + 8 + 8 * index);
    if ((platform === 3 || platform === 0) && view.getUint16(offset) === 4) {
      return offset;
    }
  }
  throw new Error("The font has no format 4 cmap subtable");
}

/** The glyph of a code point in a format 4 subtable; 0 for none. */
function glyphOf(view: DataView, subtable: number, code: number): number {
  const segments = view.getUint16(subtable + 6) / 2;
  const ends = subtable + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const ranges = deltas + segments * 2;
  for (let segment = 0; segment < segments; segment += 1) {
    if (code > view.getUint16(ends + 2 * segment)) {
      continue;
    }
    if (code < view.getUint16(starts + 2 * segment)) {
      return 0;
    }
    const delta = view.getInt16(deltas + 2 * segment);
    const range = view.getUint16(ranges + 2 * segment);
    if (range === 0) {
      return (code + delta) & 0xffff;
    }
    const glyph = view.getUint16(
      ranges + 2 * segment + range + 2 * (code - view.getUint16(starts + 2 * segment)),
    );
    return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
  }
  return 0;
}

/** The glyphs a coverage table lists, in coverage index order. */
function coverageGlyphs(view: DataView, coverage: number): readonly number[] {
  const format = view.getUint16(coverage);
  const count = view.getUint16(coverage + 2);
  if (format === 1) {
    return Array.from({ length: count }, (_, index) => view.getUint16(coverage + 4 + 2 * index));
  }
  const glyphs: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const first = view.getUint16(coverage + 4 + 6 * index);
    const last = view.getUint16(coverage + 6 + 6 * index);
    for (let glyph = first; glyph <= last; glyph += 1) {
      glyphs.push(glyph);
    }
  }
  return glyphs;
}

/** The substitutions of a single substitution subtable (format 1 or 2) as old glyph to new glyph. */
function singleSubstitutions(view: DataView, subtable: number): ReadonlyMap<number, number> {
  const format = view.getUint16(subtable);
  const glyphs = coverageGlyphs(view, subtable + view.getUint16(subtable + 2));
  const map = new Map<number, number>();
  glyphs.forEach((glyph, index) => {
    map.set(
      glyph,
      format === 1
        ? (glyph + view.getInt16(subtable + 4)) & 0xffff
        : view.getUint16(subtable + 6 + 2 * index),
    );
  });
  return map;
}

/** The substitutions of one lookup (single substitutions only), following an extension lookup. */
function lookupSubstitutions(view: DataView, lookup: number): ReadonlyMap<number, number> {
  const type = view.getUint16(lookup);
  const count = view.getUint16(lookup + 4);
  const map = new Map<number, number>();
  for (let index = 0; index < count; index += 1) {
    const subtable = lookup + view.getUint16(lookup + 6 + 2 * index);
    const target = type === 7 ? subtable + view.getUint32(subtable + 4) : subtable;
    const kind = type === 7 ? view.getUint16(subtable + 2) : type;
    if (kind !== 1) {
      throw new Error(`The lookup type ${String(kind)} is not a single substitution`);
    }
    singleSubstitutions(view, target).forEach((to, from) => map.set(from, to));
  }
  return map;
}

/** The substitutions of every lookup of every feature with this tag, applied in lookup order. */
function featureSubstitutions(view: DataView, tag: FeatureTag): ReadonlyMap<number, number> {
  const gsub = tableOffset(view, "GSUB");
  const features = gsub + view.getUint16(gsub + 6);
  const lookups = gsub + view.getUint16(gsub + 8);
  const used = new Set<number>();
  for (let index = 0; index < view.getUint16(features); index += 1) {
    const record = features + 2 + 6 * index;
    const name = String.fromCharCode(...[0, 1, 2, 3].map((at) => view.getUint8(record + at)));
    if (name === tag) {
      const feature = features + view.getUint16(record + 4);
      for (let at = 0; at < view.getUint16(feature + 2); at += 1) {
        used.add(view.getUint16(feature + 4 + 2 * at));
      }
    }
  }
  const merged = new Map<number, number>();
  for (const lookupIndex of [...used].sort((first, second) => first - second)) {
    const lookup = lookups + view.getUint16(lookups + 2 + 2 * lookupIndex);
    lookupSubstitutions(view, lookup).forEach((to, from) => merged.set(from, to));
  }
  return merged;
}

/**
 * The advance of every character of the given code point ranges that the face has.
 *
 * @param bytes - The TrueType file.
 * @param ranges - Pairs of the first and the last code point.
 * @param feature - With a feature tag: only the characters whose glyph that feature substitutes,
 *   with the advance of the substituted glyph. Without: every character, default glyphs.
 * @returns The advances in thousandths of the em.
 */
export function readAdvances(
  bytes: Uint8Array<ArrayBuffer>,
  ranges: readonly (readonly [number, number])[],
  feature?: FeatureTag,
): AdvanceMap {
  const view = new DataView(bytes.buffer);
  const unitsPerEm = view.getUint16(tableOffset(view, "head") + 18);
  const metrics = view.getUint16(tableOffset(view, "hhea") + 34);
  const hmtx = tableOffset(view, "hmtx");
  const subtable = cmapSubtable(view);
  const substitutions = feature === undefined ? undefined : featureSubstitutions(view, feature);
  const advances = new Map<number, number>();
  for (const [first, last] of ranges) {
    for (let code = first; code <= last; code += 1) {
      const glyph = glyphOf(view, subtable, code);
      const shown = substitutions === undefined ? glyph : substitutions.get(glyph);
      if (glyph !== 0 && shown !== undefined) {
        advances.set(
          code,
          Math.round((view.getUint16(hmtx + 4 * Math.min(shown, metrics - 1)) * 1000) / unitsPerEm),
        );
      }
    }
  }
  return advances;
}

/**
 * The left side bearing of every character of the given code point ranges that the face has, in
 * thousandths of the em: where the ink of the glyph starts right of its origin.
 *
 * @param bytes - The TrueType file.
 * @param ranges - Pairs of the first and the last code point.
 * @param feature - As in {@link readAdvances}: the bearing of the glyph the feature substitutes.
 * @returns The bearings in thousandths of the em.
 */
export function readLeftBearings(
  bytes: Uint8Array<ArrayBuffer>,
  ranges: readonly (readonly [number, number])[],
  feature?: FeatureTag,
): AdvanceMap {
  const view = new DataView(bytes.buffer);
  const unitsPerEm = view.getUint16(tableOffset(view, "head") + 18);
  const metrics = view.getUint16(tableOffset(view, "hhea") + 34);
  const hmtx = tableOffset(view, "hmtx");
  const subtable = cmapSubtable(view);
  const substitutions = feature === undefined ? undefined : featureSubstitutions(view, feature);
  const bearings = new Map<number, number>();
  for (const [first, last] of ranges) {
    for (let code = first; code <= last; code += 1) {
      const glyph = glyphOf(view, subtable, code);
      const shown = substitutions === undefined ? glyph : substitutions.get(glyph);
      if (glyph !== 0 && shown !== undefined) {
        const entry = shown < metrics ? hmtx + 4 * shown : undefined;
        const bearing =
          entry === undefined
            ? view.getInt16(hmtx + 4 * metrics + 2 * (shown - metrics))
            : view.getInt16(entry + 2);
        bearings.set(code, (bearing * 1000) / unitsPerEm);
      }
    }
  }
  return bearings;
}
