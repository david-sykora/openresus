const FNV_OFFSET_BASIS = 0x81_1c_9d_c5;
const FNV_PRIME = 0x01_00_01_93;
const BYTE_MASK = 0xff;
const BYTE_BITS = 8;

function mixByte(hash: number, byte: number): number {
  return Math.imul(hash ^ (byte & BYTE_MASK), FNV_PRIME) >>> 0;
}

/**
 * 32-bit FNV-1a hash over the bytes of an unsigned 32-bit integer (least
 * significant byte first) followed by the UTF-16 code units of a string (low
 * byte first).
 *
 * @param word - Integer, reduced modulo 2^32.
 * @param text - Text to mix in after the integer.
 * @returns Unsigned 32-bit hash.
 */
export function fnv1a32(word: number, text: string): number {
  let hash = FNV_OFFSET_BASIS;
  for (let shift = 0; shift < 32; shift += BYTE_BITS) {
    hash = mixByte(hash, word >>> shift);
  }
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index);
    hash = mixByte(hash, unit);
    hash = mixByte(hash, unit >>> BYTE_BITS);
  }
  return hash;
}
