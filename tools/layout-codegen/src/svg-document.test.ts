import { describe, expect, it } from "vitest";

import { LayoutSvgError } from "./errors.js";
import { parseSvgDocument } from "./svg-document.js";

const HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n<!-- a comment -->\n';

function svg(body: string, viewBox = "0 0 100 50"): string {
  return `${HEADER}<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`;
}

describe("parseSvgDocument", () => {
  it("reads the view box", () => {
    expect(parseSvgDocument(svg("", "0 0 717.42999 387.42999")).viewBox).toEqual({
      x: 0,
      y: 0,
      width: 717.42999,
      height: 387.42999,
    });
    expect(parseSvgDocument(svg("", "-5,10 200,100")).viewBox).toEqual({
      x: -5,
      y: 10,
      width: 200,
      height: 100,
    });
  });

  it("collects the tag, the attributes and the transforms of ancestors, outermost first", () => {
    const document = parseSvgDocument(
      svg(
        `<g id="outer" transform="translate(1,2)">
           <g transform="scale(2)">
             <g id="no-transform">
               <rect id="box" transform="rotate(10)" x="1" width="2" height="3"/>
             </g>
           </g>
         </g>`,
      ),
    );
    const [box] = document.elementsById.get("box") ?? [];
    expect(box?.tag).toBe("rect");
    expect(box?.transforms).toEqual(["translate(1,2)", "scale(2)", "rotate(10)"]);
    expect(box?.attributes.get("width")).toBe("2");
    const [group] = document.elementsById.get("no-transform") ?? [];
    expect(group?.transforms).toEqual(["translate(1,2)", "scale(2)"]);
    expect(document.elementsById.get("outer")?.[0]?.transforms).toEqual(["translate(1,2)"]);
  });

  it("indexes namespaced attributes and ignores elements without an id", () => {
    const document = parseSvgDocument(
      svg('<g><path id="p" editor:label="p" d="M 0 0 L 1 1"/><path d="M 0 0"/></g>'),
    );
    expect([...document.elementsById.keys()]).toEqual(["p"]);
    expect(document.elementsById.get("p")?.[0]?.attributes.get("editor:label")).toBe("p");
  });

  it("lists every element that shares an ID", () => {
    const document = parseSvgDocument(
      svg('<rect id="same" width="1" height="1"/><circle id="same" r="1"/>'),
    );
    expect(document.elementsById.get("same")?.map((element) => element.tag)).toEqual([
      "rect",
      "circle",
    ]);
  });

  it("keeps text elements so that unsupported declared IDs can be reported", () => {
    const document = parseSvgDocument(svg('<text id="label"><tspan>hello</tspan></text>'));
    expect(document.elementsById.get("label")?.[0]?.tag).toBe("text");
  });

  it("rejects text that is not well-formed XML", () => {
    expect(() => parseSvgDocument("<svg viewBox='0 0 1 1'><g></svg>")).toThrow(
      /^not well-formed XML:/,
    );
    expect(() => parseSvgDocument("")).toThrow(LayoutSvgError);
  });

  it("rejects a document without an svg root", () => {
    expect(() => parseSvgDocument('<html><body id="x"/></html>')).toThrow("no <svg> root");
  });

  it("rejects a missing or invalid view box", () => {
    expect(() => parseSvgDocument("<svg><g/></svg>")).toThrow("no viewBox");
    expect(() => parseSvgDocument(svg("", "0 0 10"))).toThrow("needs four numbers");
    expect(() => parseSvgDocument(svg("", "0 0 10 10 5"))).toThrow("needs four numbers");
    expect(() => parseSvgDocument(svg("", "0 0 0 10"))).toThrow("needs a positive size");
    expect(() => parseSvgDocument(svg("", "0 0 10 -1"))).toThrow("needs a positive size");
    expect(() => parseSvgDocument(svg("", "0 0 ten 10"))).toThrow('invalid number "ten"');
  });
});
