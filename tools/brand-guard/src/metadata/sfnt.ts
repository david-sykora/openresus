import { ascii, decodeText, requireRange, slice, uint16BE, uint32 } from "./bytes.js";

/** Version tags of a TrueType or OpenType font and of a font collection. */
const TRUETYPE_VERSION = 0x00010000;
const FONT_TAGS = new Set(["OTTO", "true", "typ1"]);
const COLLECTION_TAG = "ttcf";
const OFFSET_TABLE_BYTES = 12;
const TABLE_RECORD_BYTES = 16;
const NAME_RECORD_BYTES = 12;
const NAME_HEADER_BYTES = 6;
const COLLECTION_HEADER_BYTES = 12;
/** Platform 1 (Macintosh) stores 8-bit names; platforms 0 and 3 store UTF-16BE. */
const PLATFORM_MACINTOSH = 1;

/** True if the bytes are a TrueType or OpenType font or a font collection. */
export function isFont(bytes: Uint8Array): boolean {
  if (bytes.length < 4) {
    return false;
  }
  const tag = ascii(bytes, 0, 4);
  return uint32(bytes, 0) === TRUETYPE_VERSION || FONT_TAGS.has(tag) || tag === COLLECTION_TAG;
}

function nameRecord(table: Uint8Array, index: number, stringStart: number): string {
  const record = NAME_HEADER_BYTES + index * NAME_RECORD_BYTES;
  const platform = uint16BE(table, record);
  const nameId = uint16BE(table, record + 6);
  const length = uint16BE(table, record + 8);
  const offset = uint16BE(table, record + 10);
  const raw = slice(table, stringStart + offset, length);
  const text = decodeText(raw, platform === PLATFORM_MACINTOSH ? "latin1" : "utf-16be");
  return `name ${String(nameId)}: ${text}`;
}

function readNameTable(table: Uint8Array): readonly string[] {
  const count = uint16BE(table, 2);
  const stringStart = uint16BE(table, 4);
  requireRange(table, NAME_HEADER_BYTES, count * NAME_RECORD_BYTES);
  return Array.from({ length: count }, (_unused, index) => nameRecord(table, index, stringStart));
}

function readFontAt(bytes: Uint8Array, start: number): readonly string[] {
  const tableCount = uint16BE(bytes, start + 4);
  for (let index = 0; index < tableCount; index += 1) {
    const record = start + OFFSET_TABLE_BYTES + index * TABLE_RECORD_BYTES;
    if (ascii(bytes, record, 4) === "name") {
      return readNameTable(slice(bytes, uint32(bytes, record + 8), uint32(bytes, record + 12)));
    }
  }
  return [];
}

/**
 * The `name` table of a TrueType or OpenType font (family, designer, copyright, trademark,
 * licence and the other name records), of every font of a collection.
 */
export function readFontMetadata(bytes: Uint8Array): readonly string[] {
  if (ascii(bytes, 0, 4) !== COLLECTION_TAG) {
    return [...new Set(readFontAt(bytes, 0))];
  }
  const fontCount = uint32(bytes, 8);
  requireRange(bytes, COLLECTION_HEADER_BYTES, fontCount * 4);
  const lines = Array.from({ length: fontCount }, (_unused, index) =>
    readFontAt(bytes, uint32(bytes, COLLECTION_HEADER_BYTES + index * 4)),
  ).flat();
  return [...new Set(lines)];
}
