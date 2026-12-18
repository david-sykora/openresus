import { isMarkdownPath } from "./file-kinds.js";
import { extractLinks, maskCode } from "./markdown-text.js";

import type { MarkdownLink } from "./markdown-text.js";

/** What the link rule needs to know about the repository. */
export interface LinkContext {
  /** Every file that a link may point at. */
  readonly files: ReadonlySet<string>;
  /** The anchors of the headings of a Markdown file (cached by the caller). */
  readonly anchorsOf: (path: string) => ReadonlySet<string>;
}

/** A broken relative link before it gets its file. */
export interface LinkFinding {
  readonly line: number;
  readonly message: string;
}

function decode(target: string): string {
  try {
    return decodeURIComponent(target);
  } catch (error: unknown) {
    // A malformed percent escape is not a path we can look up; the target is used as written.
    if (error instanceof URIError) {
      return target;
    }
    throw error;
  }
}

/** Resolves `target` against the folder of `fromPath`; `undefined` when it leaves the repository. */
function resolveTarget(fromPath: string, target: string): string | undefined {
  const parts = target.startsWith("/") ? [] : fromPath.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "..") {
      if (parts.length === 0) {
        return undefined;
      }
      parts.pop();
    } else if (part !== "." && part !== "") {
      parts.push(part);
    }
  }
  return parts.join("/");
}

function isFileOrFolder(context: LinkContext, resolved: string): boolean {
  if (resolved === "" || context.files.has(resolved)) {
    return true;
  }
  const prefix = `${resolved}/`;
  for (const file of context.files) {
    if (file.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

function checkLink(
  path: string,
  link: MarkdownLink,
  context: LinkContext,
): LinkFinding | undefined {
  const hashAt = link.target.indexOf("#");
  const filePart = decode(hashAt === -1 ? link.target : link.target.slice(0, hashAt));
  const fragment = hashAt === -1 ? "" : decode(link.target.slice(hashAt + 1)).toLowerCase();
  const resolved = filePart === "" ? path : resolveTarget(path, filePart);
  if (resolved === undefined || !isFileOrFolder(context, resolved)) {
    return {
      line: link.line,
      message: `the link ${link.target} points at a file that is not in the repository`,
    };
  }
  const hasHeadings = context.files.has(resolved) && isMarkdownPath(resolved);
  if (fragment !== "" && hasHeadings && !context.anchorsOf(resolved).has(fragment)) {
    return {
      line: link.line,
      message: `the link ${link.target} points at a heading that does not exist in ${resolved}`,
    };
  }
  return undefined;
}

/**
 * Checks every relative link of a Markdown file: the file or folder it points at must be
 * tracked and, when it names a heading, the heading must exist.
 *
 * @param path - The Markdown file that holds the links.
 * @param text - Its content.
 * @param context - The files and their headings.
 * @returns The links that do not resolve, in line order.
 */
export function findBrokenLinks(
  path: string,
  text: string,
  context: LinkContext,
): readonly LinkFinding[] {
  return extractLinks(maskCode(text)).flatMap((link) => checkLink(path, link, context) ?? []);
}
