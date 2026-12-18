import { ascii, decodeText, decodeUtf16WithBom, hasAscii, slice, uint8 } from "./bytes.js";
import { printableRuns } from "./printable-runs.js";

/** Layout of the frame headers of one ID3v2 major version. */
interface FrameLayout {
  readonly idLength: number;
  readonly sizeLength: number;
  readonly headerLength: number;
  readonly syncsafeSize: boolean;
}

const ID3V2_HEADER_BYTES = 10;
const ID3V1_BYTES = 128;
const FLAG_UNSYNCHRONISED = 0x80;
const FLAG_EXTENDED_HEADER = 0x40;
const MPEG_SYNC_FIRST = 0xff;
const MPEG_SYNC_SECOND_MASK = 0xe0;
const SYNCSAFE_BITS = 7;
const BYTE_BITS = 8;
const PADDING = 0;

const LAYOUT_V22: FrameLayout = {
  idLength: 3,
  sizeLength: 3,
  headerLength: 6,
  syncsafeSize: false,
};
const LAYOUT_V23: FrameLayout = {
  idLength: 4,
  sizeLength: 4,
  headerLength: 10,
  syncsafeSize: false,
};
const LAYOUT_V24: FrameLayout = {
  idLength: 4,
  sizeLength: 4,
  headerLength: 10,
  syncsafeSize: true,
};

/** Frames other than T* and W* whose data starts with a text encoding byte. */
const ENCODED_TEXT_FRAMES = new Set(["COMM", "USLT", "COM", "ULT"]);

/** True if the bytes start with an ID3v2 tag or an MPEG audio frame. */
export function isMp3(bytes: Uint8Array): boolean {
  if (hasAscii(bytes, 0, "ID3")) {
    return true;
  }
  return (
    bytes.length >= 2 &&
    uint8(bytes, 0) === MPEG_SYNC_FIRST &&
    (uint8(bytes, 1) & MPEG_SYNC_SECOND_MASK) === MPEG_SYNC_SECOND_MASK
  );
}

function readInteger(bytes: Uint8Array, offset: number, length: number, syncsafe: boolean): number {
  const shift = syncsafe ? SYNCSAFE_BITS : BYTE_BITS;
  let value = 0;
  for (let index = 0; index < length; index += 1) {
    value = value * 2 ** shift + uint8(bytes, offset + index);
  }
  return value;
}

/** Decodes frame data after its encoding byte: 0 ISO-8859-1, 1 UTF-16 with BOM, 2 UTF-16BE, 3 UTF-8. */
function decodeEncodedText(data: Uint8Array): string {
  const text = data.subarray(1);
  switch (data.length > 0 ? uint8(data, 0) : -1) {
    case 1:
      return decodeUtf16WithBom(text);
    case 2:
      return decodeText(text, "utf-16be");
    case 3:
      return decodeText(text, "utf-8");
    default:
      return decodeText(text, "latin1");
  }
}

function frameText(id: string, data: Uint8Array): string {
  const isText = id.startsWith("T") || id.startsWith("W") || ENCODED_TEXT_FRAMES.has(id);
  // Text frames separate several values with NUL; other frames (pictures, private data) are
  // binary, so only their printable runs are kept.
  const text = isText ? decodeEncodedText(data) : printableRuns(data).join(" ");
  return `${id}: ${text.replaceAll("\0", " ")}`;
}

function readFrames(tag: Uint8Array, layout: FrameLayout): readonly string[] {
  const lines: string[] = [];
  let offset = 0;
  while (offset + layout.headerLength <= tag.length && uint8(tag, offset) !== PADDING) {
    const id = ascii(tag, offset, layout.idLength);
    const sizeOffset = offset + layout.idLength;
    const size = readInteger(tag, sizeOffset, layout.sizeLength, layout.syncsafeSize);
    lines.push(frameText(id, slice(tag, offset + layout.headerLength, size)));
    offset += layout.headerLength + size;
  }
  return lines;
}

function layoutFor(majorVersion: number): FrameLayout {
  if (majorVersion === 2) {
    return LAYOUT_V22;
  }
  return majorVersion === 4 ? LAYOUT_V24 : LAYOUT_V23;
}

function readId3v2(bytes: Uint8Array): readonly string[] {
  if (!hasAscii(bytes, 0, "ID3")) {
    return [];
  }
  const flags = uint8(bytes, 5);
  const size = readInteger(bytes, 6, 4, true);
  const tag = slice(bytes, ID3V2_HEADER_BYTES, size);
  // An unsynchronised tag or one with an extended header is not walked frame by frame; its
  // printable runs still carry every text it holds.
  if ((flags & (FLAG_UNSYNCHRONISED | FLAG_EXTENDED_HEADER)) !== 0) {
    return printableRuns(tag).map((run) => `ID3: ${run}`);
  }
  return readFrames(tag, layoutFor(uint8(bytes, 3)));
}

function readId3v1(bytes: Uint8Array): readonly string[] {
  const start = bytes.length - ID3V1_BYTES;
  if (start < 0 || !hasAscii(bytes, start, "TAG")) {
    return [];
  }
  const fields = decodeText(bytes.subarray(start + 3), "latin1");
  return [`ID3v1: ${fields.replaceAll("\0", " ").trim()}`];
}

/** The texts of the ID3v2 tag at the start and the ID3v1 tag at the end of an MP3 file. */
export function readMp3Metadata(bytes: Uint8Array): readonly string[] {
  return [...readId3v2(bytes), ...readId3v1(bytes)];
}
