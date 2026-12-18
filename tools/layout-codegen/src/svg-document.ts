import { XMLParser } from "fast-xml-parser";
import { SyntaxValidator } from "fast-xml-validator";

import { LayoutSvgError } from "./errors.js";
import { parseNumberList } from "./numbers.js";

import type { SvgAttributes } from "./geometry.js";

/** An element with an `id`, together with the `transform` values of its ancestors. */
export interface SvgElement {
  readonly tag: string;
  readonly attributes: SvgAttributes;
  /** `transform` attribute values from the outermost ancestor to the element itself (only elements that have one). */
  readonly transforms: readonly string[];
}

/** The SVG `viewBox`: the user-unit rectangle that is mapped onto the stage. */
export interface ViewBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** What the layout needs from an SVG document. */
export interface SvgDocument {
  readonly viewBox: ViewBox;
  /** Every element with an `id`, by ID; more than one entry means the ID is not unique. */
  readonly elementsById: ReadonlyMap<string, readonly SvgElement[]>;
}

type XmlNode = Readonly<Record<string, unknown>>;

const ATTRIBUTES_KEY = ":@";
const TEXT_KEY = "#text";

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: "",
  parseAttributeValue: false,
  ignoreDeclaration: true,
  ignorePiTags: true,
  // Entities are not needed (only numeric attributes and IDs are read); switching
  // entity processing off also rules out entity expansion attacks.
  processEntities: false,
});

function isRecord(value: unknown): value is XmlNode {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function childNodes(value: unknown): readonly XmlNode[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const nodes: XmlNode[] = [];
  for (const item of value) {
    if (isRecord(item)) {
      nodes.push(item);
    }
  }
  return nodes;
}

/** The element name of a node and its child nodes; undefined for text nodes. */
function elementOf(node: XmlNode): readonly [tag: string, children: unknown] | undefined {
  return Object.entries(node).find(([key]) => key !== ATTRIBUTES_KEY && key !== TEXT_KEY);
}

function attributesOf(node: XmlNode): SvgAttributes {
  const raw: unknown = Object.entries(node).find(([key]) => key === ATTRIBUTES_KEY)?.[1];
  if (!isRecord(raw)) {
    return new Map();
  }
  const attributes = new Map<string, string>();
  for (const [name, value] of Object.entries(raw)) {
    if (typeof value === "string") {
      attributes.set(name, value);
    }
  }
  return attributes;
}

function collect(
  nodes: readonly XmlNode[],
  inherited: readonly string[],
  elementsById: Map<string, SvgElement[]>,
): void {
  for (const node of nodes) {
    const element = elementOf(node);
    if (element === undefined) {
      continue;
    }
    const [tag, children] = element;
    const attributes = attributesOf(node);
    const ownTransform = attributes.get("transform");
    const transforms = ownTransform === undefined ? inherited : [...inherited, ownTransform];
    const id = attributes.get("id");
    if (id !== undefined) {
      elementsById.set(id, [...(elementsById.get(id) ?? []), { tag, attributes, transforms }]);
    }
    collect(childNodes(children), transforms, elementsById);
  }
}

function parseViewBox(root: XmlNode): ViewBox {
  const text = attributesOf(root).get("viewBox");
  if (text === undefined) {
    throw new LayoutSvgError("the <svg> element has no viewBox attribute");
  }
  const [x, y, width, height, ...extra] = parseNumberList(text, 'attribute "viewBox"');
  if (
    x === undefined ||
    y === undefined ||
    width === undefined ||
    height === undefined ||
    extra.length > 0
  ) {
    throw new LayoutSvgError(`attribute "viewBox" needs four numbers: "${text}"`);
  }
  if (width <= 0 || height <= 0) {
    throw new LayoutSvgError(`attribute "viewBox" needs a positive size: "${text}"`);
  }
  return { x, y, width, height };
}

/**
 * Reads the view box and indexes all elements that have an `id`.
 *
 * @throws LayoutSvgError when the text is not well-formed XML, has no `<svg>` root or has an invalid `viewBox`.
 */
export function parseSvgDocument(text: string): SvgDocument {
  try {
    SyntaxValidator.validate(text);
  } catch (error: unknown) {
    // The validator throws for malformed XML; the reason is reported as a problem of the SVG.
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new LayoutSvgError(`not well-formed XML: ${reason}`);
  }
  const parsed: unknown = parser.parse(text);
  const roots = childNodes(parsed);
  const root = roots.find((node) => elementOf(node)?.[0] === "svg");
  if (root === undefined) {
    throw new LayoutSvgError("the document has no <svg> root element");
  }
  const viewBox = parseViewBox(root);
  const elementsById = new Map<string, SvgElement[]>();
  collect(roots, [], elementsById);
  return { viewBox, elementsById };
}
