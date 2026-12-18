/** A link of a Markdown file: the line it stands on and its target as written. */
export interface MarkdownLink {
  readonly line: number;
  readonly target: string;
}

const FENCE = /^\s*(`{3,}|~{3,})/u;
const INLINE_CODE = /(`+)[^`]+\1(?!`)/gu;
const INLINE_LINK = /\]\(([^)]*)\)/gu;
const LINK_DEFINITION = /^\s{0,3}\[[^\]]+\]:\s*(<[^>]*>|\S+)/u;
const HEADING = /^ {0,3}#{1,6}\s+(.*?)\s*#*\s*$/u;
const EXTERNAL_TARGET = /^(?:[A-Za-z][A-Za-z0-9+.-]*:|\/\/)/u;

function blank(text: string): string {
  return " ".repeat(text.length);
}

/**
 * Replaces the content of fenced code blocks and inline code spans by spaces, so that a link or a
 * heading that only appears as an example is not found. Line numbers and columns do not change.
 *
 * @param text - Content of a Markdown file.
 * @returns The same text with the code blanked out.
 */
export function maskCode(text: string): string {
  let fence: string | undefined;
  return text
    .split("\n")
    .map((line) => {
      const marker = FENCE.exec(line)?.[1];
      if (fence !== undefined) {
        if (
          marker !== undefined &&
          marker.startsWith(fence.charAt(0)) &&
          marker.length >= fence.length
        ) {
          fence = undefined;
        }
        return blank(line);
      }
      if (marker !== undefined) {
        fence = marker;
        return blank(line);
      }
      return line.replace(INLINE_CODE, blank);
    })
    .join("\n");
}

/** The target inside the parentheses of an inline link: `<a b.md>` or the first word, without a title. */
function targetOf(inside: string): string {
  const trimmed = inside.trim();
  if (trimmed.startsWith("<")) {
    const close = trimmed.indexOf(">");
    return close === -1 ? trimmed.slice(1) : trimmed.slice(1, close);
  }
  return trimmed.split(/\s/u)[0] ?? "";
}

function stripAngleBrackets(target: string): string {
  return target.startsWith("<") && target.endsWith(">") ? target.slice(1, -1) : target;
}

/**
 * The links of a Markdown file whose target stays inside the repository: inline links and
 * images (`[text](target)`) and link definitions (`[id]: target`), outside code.
 *
 * @param masked - The file after `maskCode`.
 * @returns The relative targets, in line order; addresses with a scheme (`https:`, `mailto:`) are left out.
 */
export function extractLinks(masked: string): readonly MarkdownLink[] {
  const links: MarkdownLink[] = [];
  masked.split("\n").forEach((line, index) => {
    const targets = [...line.matchAll(INLINE_LINK)].map((match) => targetOf(match[1] ?? ""));
    const definition = LINK_DEFINITION.exec(line)?.[1];
    if (definition !== undefined) {
      targets.push(definition);
    }
    for (const raw of targets) {
      const target = stripAngleBrackets(raw);
      if (target !== "" && !EXTERNAL_TARGET.test(target)) {
        links.push({ line: index + 1, target });
      }
    }
  });
  return links;
}

/** The anchor that GitHub gives a heading: lower case, no punctuation, spaces as hyphens. */
export function slugOf(headingText: string): string {
  return headingText
    .replace(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replace(/[`*]/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .trim()
    .replace(/\s/gu, "-");
}

/**
 * The anchors of all headings of a Markdown file; a second heading with the same text gets
 * `-1`, a third `-2`, as on GitHub.
 *
 * @param masked - The file after `maskCode`.
 */
export function headingAnchors(masked: string): ReadonlySet<string> {
  const seen = new Map<string, number>();
  const anchors = new Set<string>();
  for (const line of masked.split("\n")) {
    const heading = HEADING.exec(line)?.[1];
    if (heading !== undefined) {
      const slug = slugOf(heading);
      const count = seen.get(slug) ?? 0;
      seen.set(slug, count + 1);
      anchors.add(count === 0 ? slug : `${slug}-${String(count)}`);
    }
  }
  return anchors;
}
