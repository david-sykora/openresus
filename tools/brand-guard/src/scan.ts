import { readBinaryMetadata, readSvgMetadata } from "./metadata/read-metadata.js";

import type { TermMatcher } from "./matcher.js";
import type { MetadataResult } from "./metadata/read-metadata.js";

/** Where a violation was found. */
export type ViolationLocation = "path" | "content" | "metadata" | "commitMessage";

/** One denylisted term found somewhere. */
export interface Violation {
  readonly source: string;
  readonly location: ViolationLocation;
  readonly line: number;
  readonly term: string;
}

/** A file whose metadata could not be read, so it could not be checked. */
export interface UnreadableFile {
  readonly source: string;
  readonly reason: string;
}

/** Everything one scan found. */
export interface ScanReport {
  readonly violations: readonly Violation[];
  readonly unreadable: readonly UnreadableFile[];
}

/** Access to file data needed by the scanner. */
export interface FileAccess {
  readonly readFile: (path: string) => Uint8Array;
}

const BINARY_SNIFF_BYTES = 8000;
const NUL_BYTE = 0;
const SVG_EXTENSION = ".svg";

/** Returns true if the content looks binary (contains a NUL byte near the start). */
export function isBinary(content: Uint8Array): boolean {
  return content.subarray(0, BINARY_SNIFF_BYTES).includes(NUL_BYTE);
}

function toViolations(
  matcher: TermMatcher,
  text: string,
  source: string,
  location: ViolationLocation,
): readonly Violation[] {
  return matcher
    .findMatches(text)
    .map((match) => ({ source, location, line: match.line, term: match.term }));
}

function metadataOf(path: string, content: Uint8Array): MetadataResult | undefined {
  if (isBinary(content)) {
    return readBinaryMetadata(content);
  }
  if (path.toLowerCase().endsWith(SVG_EXTENSION)) {
    return readSvgMetadata(new TextDecoder().decode(content));
  }
  return undefined;
}

function scanFile(path: string, matcher: TermMatcher, content: Uint8Array): ScanReport {
  const violations = [...toViolations(matcher, path, path, "path")];
  if (!isBinary(content)) {
    violations.push(...toViolations(matcher, new TextDecoder().decode(content), path, "content"));
  }
  const metadata = metadataOf(path, content);
  if (metadata?.kind === "unreadable") {
    return { violations, unreadable: [{ source: path, reason: metadata.reason }] };
  }
  if (metadata !== undefined) {
    violations.push(...toViolations(matcher, metadata.text, path, "metadata"));
  }
  return { violations, unreadable: [] };
}

/**
 * Scans file paths, text contents and embedded metadata (PNG, WebP, MP3, font and SVG, read by
 * the readers in `metadata/`) for denylisted terms. A binary file whose metadata cannot be read
 * is reported as unreadable, never skipped.
 */
export function scanFiles(
  paths: readonly string[],
  matcher: TermMatcher,
  access: FileAccess,
): ScanReport {
  const reports = paths.map((path) => scanFile(path, matcher, access.readFile(path)));
  return {
    violations: reports.flatMap((report) => report.violations),
    unreadable: reports.flatMap((report) => report.unreadable),
  };
}

/** Scans a commit message for denylisted terms. */
export function scanCommitMessage(message: string, matcher: TermMatcher): readonly Violation[] {
  return toViolations(matcher, message, "commit message", "commitMessage");
}
