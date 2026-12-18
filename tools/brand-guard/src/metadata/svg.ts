/**
 * Metadata of an SVG file. The scanner already checks the whole SVG text, so this adds what a
 * plain text scan misses: the texts of `<title>`, `<desc>` and `<metadata>` with XML character
 * references decoded (`&#65;` hides an "A" from a text scan), and the raster images embedded as
 * base64 `data:` URLs, whose own metadata the binary readers check.
 */

const TEXT_ELEMENTS = /<(title|desc|metadata)\b[^>]*>([^]*?)<\/\1\s*>/giu;
const EMBEDDED_IMAGE = /data:image\/[a-z+.-]+;base64,([a-z0-9+/=\s]+)/giu;
const CHARACTER_REFERENCE = /&(#x[0-9a-f]+|#[0-9]+|lt|gt|amp|quot|apos);/giu;
const NAMED_REFERENCES = new Map([
  ["lt", "<"],
  ["gt", ">"],
  ["amp", "&"],
  ["quot", '"'],
  ["apos", "'"],
]);
const HEX_RADIX = 16;
const DECIMAL_RADIX = 10;

const MAX_CODE_POINT = 0x10ffff;

function fromCodePoint(codePoint: number, original: string): string {
  // A reference outside the Unicode range is not a character; it stays as written.
  return codePoint <= MAX_CODE_POINT ? String.fromCodePoint(codePoint) : original;
}

function decodeReference(match: string, name: string): string {
  const lower = name.toLowerCase();
  if (lower.startsWith("#x")) {
    return fromCodePoint(Number.parseInt(lower.slice(2), HEX_RADIX), match);
  }
  if (lower.startsWith("#")) {
    return fromCodePoint(Number.parseInt(lower.slice(1), DECIMAL_RADIX), match);
  }
  return NAMED_REFERENCES.get(lower) ?? match;
}

/** Replaces the XML character references of a text by the characters they stand for. */
export function decodeCharacterReferences(text: string): string {
  return text.replace(CHARACTER_REFERENCE, decodeReference);
}

/** The decoded contents of every `<title>`, `<desc>` and `<metadata>` element. */
export function svgTextElements(text: string): readonly string[] {
  return [...text.matchAll(TEXT_ELEMENTS)].map(
    (match) => `${match[1] ?? ""}: ${decodeCharacterReferences(match[2] ?? "")}`,
  );
}

/** The bytes of every raster image embedded as a base64 `data:` URL. */
export function svgEmbeddedImages(text: string): readonly Uint8Array[] {
  return [...text.matchAll(EMBEDDED_IMAGE)].map((match) =>
    Uint8Array.from(Buffer.from((match[1] ?? "").replace(/\s/gu, ""), "base64")),
  );
}
