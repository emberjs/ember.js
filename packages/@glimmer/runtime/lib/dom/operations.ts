import type {
  Bounds,
  Dict,
  Namespace,
  Nullable,
  PlatformTrustedHTML,
  SimpleComment,
  SimpleDocument,
  SimpleElement,
  SimpleNode,
  SimpleText,
} from '@glimmer/interfaces';
import {
  INSERT_BEFORE_BEGIN,
  INSERT_BEFORE_END,
  NS_MATHML,
  NS_SVG,
} from '@glimmer/constants/lib/dom';
import { expect } from '@glimmer/debug-util/lib/platform-utils';

import { ConcreteBounds } from '../bounds';

// https://html.spec.whatwg.org/multipage/parsing.html#html-integration-point
const SVG_INTEGRATION_POINTS = new Set(['foreignobject', 'desc', 'title']);

// https://html.spec.whatwg.org/multipage/parsing.html#mathml-text-integration-point
const MATHML_TEXT_INTEGRATION_POINTS = new Set(['mi', 'mo', 'mn', 'ms', 'mtext']);

// http://www.w3.org/TR/html/syntax.html#adjust-svg-attributes
// TODO: Adjust SVG attributes

// http://www.w3.org/TR/html/syntax.html#parsing-main-inforeign
// TODO: Adjust SVG elements

// http://www.w3.org/TR/html/syntax.html#parsing-main-inforeign
export const BLACKLIST_TABLE = Object.create(null) as Dict<1>;

// Whether `tag` (lowercased) inside the SVG or MathML element `context` stays
// in the context's namespace `ns`, rather than being created by the HTML rules.
// The parser lowercases tag names, so `<foreignobject>` is an integration point.
function isForeignChild(context: SimpleElement, ns: Namespace, tag: string): boolean {
  let name = context.tagName.toLowerCase();

  if (ns === NS_SVG) {
    return !SVG_INTEGRATION_POINTS.has(name);
  }

  if (MATHML_TEXT_INTEGRATION_POINTS.has(name)) {
    return tag === 'mglyph' || tag === 'malignmark';
  }

  if (name === 'annotation-xml') {
    if (tag === 'svg') return false;
    let encoding = (context.getAttribute('encoding') || '').toLowerCase();
    return encoding !== 'text/html' && encoding !== 'application/xhtml+xml';
  }

  return true;
}

export class DOMOperations {
  declare protected uselessElement: SimpleElement; // Set by this.setupUselessElement() in constructor

  constructor(protected document: SimpleDocument) {
    this.setupUselessElement();
  }

  // split into separate method so that NodeDOMTreeConstruction
  // can override it.
  protected setupUselessElement() {
    this.uselessElement = this.document.createElement('div');
  }

  // Follows the HTML parser's tree construction dispatcher, so an element gets
  // the namespace the browser gives it when it parses server-rendered HTML.
  // https://html.spec.whatwg.org/multipage/parsing.html#tree-construction-dispatcher
  createElement(tag: string, context?: SimpleElement): SimpleElement {
    if (context) {
      let ns = context.namespaceURI as Namespace;

      if (ns === NS_SVG || ns === NS_MATHML) {
        // The parser lowercases tag names. Only SVG and MathML content pays for it.
        let name = tag.toLowerCase();

        if (isForeignChild(context, ns, name)) {
          // FIXME: This does not properly handle <font> with color, face, or
          // size attributes, which is also disallowed by the spec. We should fix
          // this.
          if (BLACKLIST_TABLE[name]) {
            throw new Error(`Cannot create a ${tag} inside an SVG context`);
          }

          return this.document.createElementNS(ns, tag);
        }

        tag = name;
      }
    }

    if (tag === 'svg') {
      return this.document.createElementNS(NS_SVG, tag);
    } else if (tag === 'math') {
      return this.document.createElementNS(NS_MATHML, tag);
    } else {
      return this.document.createElement(tag);
    }
  }

  insertBefore(parent: SimpleElement, node: SimpleNode, reference: Nullable<SimpleNode>) {
    parent.insertBefore(node, reference);
  }

  insertHTMLBefore(
    parent: SimpleElement,
    nextSibling: Nullable<SimpleNode>,
    html: string | PlatformTrustedHTML
  ): Bounds {
    if (html === '') {
      const comment = this.createComment('');
      parent.insertBefore(comment, nextSibling);
      return new ConcreteBounds(parent, comment, comment);
    }

    // simple-dom types insertAdjacentHTML as string only; browsers also take a TrustedHTML,
    // which only an interactive render passes.
    const markup = html as string;

    const prev = nextSibling ? nextSibling.previousSibling : parent.lastChild;
    let last: SimpleNode;

    if (nextSibling === null) {
      parent.insertAdjacentHTML(INSERT_BEFORE_END, markup);
      last = expect(parent.lastChild, 'bug in insertAdjacentHTML?');
    } else if (nextSibling instanceof HTMLElement) {
      nextSibling.insertAdjacentHTML('beforebegin', markup);
      last = expect(nextSibling.previousSibling, 'bug in insertAdjacentHTML?');
    } else {
      // Non-element nodes do not support insertAdjacentHTML, so add an
      // element and call it on that element. Then remove the element.
      const { uselessElement } = this;

      parent.insertBefore(uselessElement, nextSibling);
      uselessElement.insertAdjacentHTML(INSERT_BEFORE_BEGIN, markup);
      last = expect(uselessElement.previousSibling, 'bug in insertAdjacentHTML?');
      parent.removeChild(uselessElement);
    }

    const first = expect(prev ? prev.nextSibling : parent.firstChild, 'bug in insertAdjacentHTML?');
    return new ConcreteBounds(parent, first, last);
  }

  createTextNode(text: string): SimpleText {
    return this.document.createTextNode(text);
  }

  createComment(data: string): SimpleComment {
    return this.document.createComment(data);
  }
}

export function moveNodesBefore(
  source: SimpleNode,
  target: SimpleElement,
  nextSibling: Nullable<SimpleNode>
): Bounds {
  const first = expect(source.firstChild, 'source is empty');
  let last: SimpleNode = first;
  let current: Nullable<SimpleNode> = first;

  while (current) {
    const next: Nullable<SimpleNode> = current.nextSibling;

    target.insertBefore(current, nextSibling);

    last = current;
    current = next;
  }

  return new ConcreteBounds(target, first, last);
}
