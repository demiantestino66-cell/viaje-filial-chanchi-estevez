declare module 'next/dist/compiled/node-html-parser' {
  interface Element {
    tagName: string; text: string;
    getAttribute(name: string): string | undefined;
    querySelector(selector: string): Element | null;
    querySelectorAll(selector: string): Element[];
  }
  export function parse(html: string): Element;
}
