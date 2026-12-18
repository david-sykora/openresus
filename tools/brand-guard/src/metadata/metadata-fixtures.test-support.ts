/**
 * Builders of tiny binary files for the metadata reader tests. The fixtures are made in the
 * tests from neutral words, so no binary fixture is committed.
 */
import { deflateSync } from "node:zlib";

/** One chunk of a PNG or WebP file. */
export interface FixtureChunk {
  readonly type: string;
  readonly data: Uint8Array;
}

/** One frame of an ID3v2 tag. */
export interface FixtureFrame {
  readonly id: string;
  readonly data: Uint8Array;
}

/** One record of a font `name` table. */
export interface FixtureName {
  readonly platform: number;
  readonly nameId: number;
  readonly text: Uint8Array;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const BYTE_MASK = 0xff;
const SYNCSAFE_MASK = 0x7f;

/** Concatenates byte arrays and plain byte values. */
export function bytesOf(...parts: readonly (Uint8Array | readonly number[])[]): Uint8Array {
  return Uint8Array.from(parts.flatMap((part) => [...part]));
}

/** ISO-8859-1 bytes of a text (the fixtures use ASCII only). */
export function latin1(text: string): Uint8Array {
  return Uint8Array.from(
    { length: text.length },
    (_unused, index) => text.charCodeAt(index) & BYTE_MASK,
  );
}

/** UTF-8 bytes of a text. */
export function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** UTF-16 bytes of a text, big-endian unless `littleEndian` is set. */
export function utf16(text: string, littleEndian = false): Uint8Array {
  const view = new DataView(new ArrayBuffer(text.length * 2));
  for (let index = 0; index < text.length; index += 1) {
    view.setUint16(index * 2, text.charCodeAt(index), littleEndian);
  }
  return new Uint8Array(view.buffer);
}

/** A 16-bit big-endian integer. */
export function u16(value: number): Uint8Array {
  const view = new DataView(new ArrayBuffer(2));
  view.setUint16(0, value, false);
  return new Uint8Array(view.buffer);
}

/** A 32-bit integer, big-endian unless `littleEndian` is set. */
export function u32(value: number, littleEndian = false): Uint8Array {
  const view = new DataView(new ArrayBuffer(4));
  view.setUint32(0, value, littleEndian);
  return new Uint8Array(view.buffer);
}

/** A 28-bit syncsafe integer of ID3v2 (seven bits per byte). */
export function syncsafe(value: number): Uint8Array {
  return Uint8Array.from([21, 14, 7, 0].map((shift) => (value >>> shift) & SYNCSAFE_MASK));
}

/** zlib-compressed bytes. */
export function deflate(bytes: Uint8Array): Uint8Array {
  return Uint8Array.from(deflateSync(bytes));
}

/** A PNG file of the given chunks followed by IEND (CRCs are zero; the reader does not check them). */
export function pngFile(chunks: readonly FixtureChunk[], withEnd = true): Uint8Array {
  const all = withEnd ? [...chunks, { type: "IEND", data: new Uint8Array() }] : chunks;
  return bytesOf(
    PNG_SIGNATURE,
    ...all.flatMap((chunk) => [u32(chunk.data.length), latin1(chunk.type), chunk.data, u32(0)]),
  );
}

/** A WebP file of the given chunks; odd sizes are padded. */
export function webpFile(chunks: readonly FixtureChunk[]): Uint8Array {
  const body = bytesOf(
    latin1("WEBP"),
    ...chunks.flatMap((chunk) => [
      latin1(chunk.type),
      u32(chunk.data.length, true),
      chunk.data,
      chunk.data.length % 2 === 1 ? [0] : [],
    ]),
  );
  return bytesOf(latin1("RIFF"), u32(body.length, true), body);
}

/** An ID3v2 tag of the given version and flags with frames of four-character ids. */
export function id3Tag(frames: readonly FixtureFrame[], majorVersion = 3, flags = 0): Uint8Array {
  const size = (length: number): Uint8Array =>
    majorVersion === 4 ? syncsafe(length) : u32(length);
  const body = bytesOf(
    ...frames.flatMap((frame) => [latin1(frame.id), size(frame.data.length), [0, 0], frame.data]),
  );
  return bytesOf(latin1("ID3"), [majorVersion, 0, flags], syncsafe(body.length), body);
}

/** An ID3v2.2 tag (three-character ids, 24-bit sizes). */
export function id3v22Tag(frames: readonly FixtureFrame[]): Uint8Array {
  const body = bytesOf(
    ...frames.flatMap((frame) => [
      latin1(frame.id),
      u32(frame.data.length).subarray(1),
      frame.data,
    ]),
  );
  return bytesOf(latin1("ID3"), [2, 0, 0], syncsafe(body.length), body);
}

/** An ID3v1 trailer of 128 bytes with the title field set. */
export function id3v1Trailer(title: string): Uint8Array {
  const trailer = new Uint8Array(128);
  trailer.set(latin1("TAG"), 0);
  trailer.set(latin1(title), 3);
  return trailer;
}

/** A font `name` table. */
export function nameTable(names: readonly FixtureName[]): Uint8Array {
  const stringStart = 6 + names.length * 12;
  let offset = 0;
  const records = names.map((name) => {
    const record = bytesOf(
      u16(name.platform),
      u16(1),
      u16(0),
      u16(name.nameId),
      u16(name.text.length),
      u16(offset),
    );
    offset += name.text.length;
    return record;
  });
  return bytesOf(
    u16(0),
    u16(names.length),
    u16(stringStart),
    ...records,
    ...names.map((name) => name.text),
  );
}

/** A TrueType font that holds only the given tables. */
export function fontFile(tables: readonly FixtureChunk[], start = 0): Uint8Array {
  const directoryEnd = start + 12 + tables.length * 16;
  let offset = directoryEnd;
  const records = tables.map((table) => {
    const record = bytesOf(latin1(table.type), u32(0), u32(offset), u32(table.data.length));
    offset += table.data.length;
    return record;
  });
  return bytesOf(
    u32(0x00010000),
    u16(tables.length),
    [0, 0, 0, 0, 0, 0],
    ...records,
    ...tables.map((table) => table.data),
  );
}
