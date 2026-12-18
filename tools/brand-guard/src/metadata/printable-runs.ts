/**
 * Printable text inside binary metadata payloads (EXIF, ICC profiles, non-text ID3 frames).
 *
 * These payloads are binary structures whose texts are ASCII or UTF-16 strings, and the
 * vendor-specific parts (maker notes, private frames) are exactly where a product name would
 * hide. Extracting every printable run, like the `strings` tool, finds all of them without a
 * parser per structure.
 */

/** Shortest run that is reported; shorter runs are noise. */
export const MIN_RUN_LENGTH = 4;

const TAB = 0x09;
const FIRST_PRINTABLE = 0x20;
const LAST_PRINTABLE = 0x7e;
/** UTF-16 runs are limited to the Latin blocks, so random binary data rarely forms one. */
const FIRST_NON_LATIN = 0x0250;
const FIRST_C1_CONTROL = 0x7f;
const LAST_C1_CONTROL = 0x9f;

function isPrintableByte(code: number): boolean {
  return code === TAB || (code >= FIRST_PRINTABLE && code <= LAST_PRINTABLE);
}

function isPrintableUnit(code: number): boolean {
  const isC1Control = code >= FIRST_C1_CONTROL && code <= LAST_C1_CONTROL;
  return code < FIRST_NON_LATIN && !isC1Control && (code === TAB || code >= FIRST_PRINTABLE);
}

class RunCollector {
  private current = "";
  private readonly runs: string[] = [];

  public add(code: number, printable: boolean): void {
    if (printable) {
      this.current += String.fromCharCode(code);
      return;
    }
    this.flush();
  }

  public result(): readonly string[] {
    this.flush();
    return this.runs;
  }

  private flush(): void {
    if (this.current.trim().length >= MIN_RUN_LENGTH) {
      this.runs.push(this.current.trim());
    }
    this.current = "";
  }
}

function eightBitRuns(bytes: Uint8Array): readonly string[] {
  const collector = new RunCollector();
  for (const byte of bytes) {
    collector.add(byte, isPrintableByte(byte));
  }
  return collector.result();
}

function utf16Runs(bytes: Uint8Array, start: number, littleEndian: boolean): readonly string[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const collector = new RunCollector();
  for (let offset = start; offset + 1 < bytes.length; offset += 2) {
    const unit = view.getUint16(offset, littleEndian);
    collector.add(unit, isPrintableUnit(unit));
  }
  return collector.result();
}

/** Every printable run of at least {@link MIN_RUN_LENGTH} characters: 8-bit ASCII and UTF-16. */
export function printableRuns(bytes: Uint8Array): readonly string[] {
  const runs = [
    ...eightBitRuns(bytes),
    ...utf16Runs(bytes, 0, true),
    ...utf16Runs(bytes, 1, true),
    ...utf16Runs(bytes, 0, false),
    ...utf16Runs(bytes, 1, false),
  ];
  return [...new Set(runs)];
}
