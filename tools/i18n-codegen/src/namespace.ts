const WORD_PATTERN = /^[a-z0-9]+$/;
const FIRST_WORD_PATTERN = /^[a-z][a-z0-9]*$/;
const FILE_SUFFIX = ".json";

function camelCase(segment: string): string {
  const [first = "", ...rest] = segment.split("-");
  return first + rest.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("");
}

function isKebabSegment(segment: string): boolean {
  const [first = "", ...rest] = segment.split("-");
  return FIRST_WORD_PATTERN.test(first) && rest.every((word) => WORD_PATTERN.test(word));
}

/**
 * Converts a catalogue file name to its namespace path: dot-separated
 * segments, each with kebab-case words camel-cased.
 * `control-panel.json` becomes `["controlPanel"]` and `device.monitor-l15.json`
 * becomes `["device", "monitorL15"]`.
 *
 * Returns undefined when the name does not end in `.json` or a segment is not
 * lower-case kebab-case.
 */
export function namespaceFromFileName(fileName: string): readonly string[] | undefined {
  if (!fileName.endsWith(FILE_SUFFIX)) {
    return undefined;
  }
  const segments = fileName.slice(0, -FILE_SUFFIX.length).split(".");
  if (!segments.every(isKebabSegment)) {
    return undefined;
  }
  return segments.map(camelCase);
}
