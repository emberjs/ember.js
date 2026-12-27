import type { Dict, WellKnownAttrName, WellKnownTagName } from '@glimmer/interfaces';
import { WellKnownAttrNames, WellKnownTagNames } from '@glimmer/wire-format/lib/well-known';

// There is a small whitelist of namespaced attributes specially
// enumerated in
// https://www.w3.org/TR/html/syntax.html#attributes-0
//
// > When a foreign element has one of the namespaced attributes given by
// > the local name and namespace of the first and second cells of a row
// > from the following table, it must be written using the name given by
// > the third cell from the same row.
//
// In all other cases, colons are interpreted as a regular character
// with no special meaning:
//
// > No other namespaced attribute can be expressed in the HTML syntax.

const XLINK = 'http://www.w3.org/1999/xlink';
const XML = 'http://www.w3.org/XML/1998/namespace';
const XMLNS = 'http://www.w3.org/2000/xmlns/';

const WHITELIST: Dict<string | undefined> = {
  'xlink:actuate': XLINK,
  'xlink:arcrole': XLINK,
  'xlink:href': XLINK,
  'xlink:role': XLINK,
  'xlink:show': XLINK,
  'xlink:title': XLINK,
  'xlink:type': XLINK,
  'xml:base': XML,
  'xml:lang': XML,
  'xml:space': XML,
  xmlns: XMLNS,
  'xmlns:xlink': XMLNS,
};

export function getAttrNamespace(attrName: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(WHITELIST, attrName)
    ? WHITELIST[attrName]
    : undefined;
}

const DEFLATE_TAG_TABLE: {
  [tagName: string]: WellKnownTagName | undefined;
} = {
  div: WellKnownTagNames.div,
  span: WellKnownTagNames.span,
  p: WellKnownTagNames.p,
  a: WellKnownTagNames.a,
};

const INFLATE_TAG_TABLE: {
  [I in WellKnownTagName]: string;
} = ['div', 'span', 'p', 'a'];

export function deflateTagName(tagName: string): string | WellKnownTagName {
  return Object.prototype.hasOwnProperty.call(DEFLATE_TAG_TABLE, tagName)
    ? (DEFLATE_TAG_TABLE[tagName] as WellKnownTagName)
    : tagName;
}

export function inflateTagName(tagName: string | WellKnownTagName): string {
  return typeof tagName === 'string' ? tagName : INFLATE_TAG_TABLE[tagName];
}

const DEFLATE_ATTR_TABLE: {
  [tagName: string]: WellKnownAttrName | undefined;
} = {
  class: WellKnownAttrNames.class,
  id: WellKnownAttrNames.id,
  value: WellKnownAttrNames.value,
  name: WellKnownAttrNames.name,
  type: WellKnownAttrNames.type,
  style: WellKnownAttrNames.style,
  href: WellKnownAttrNames.href,
};

const INFLATE_ATTR_TABLE: {
  [I in WellKnownAttrName]: string;
} = ['class', 'id', 'value', 'name', 'type', 'style', 'href'];

export function deflateAttrName(attrName: string): string | WellKnownAttrName {
  return Object.prototype.hasOwnProperty.call(DEFLATE_ATTR_TABLE, attrName)
    ? (DEFLATE_ATTR_TABLE[attrName] as WellKnownAttrName)
    : attrName;
}

export function inflateAttrName(attrName: string | WellKnownAttrName): string {
  return typeof attrName === 'string' ? attrName : INFLATE_ATTR_TABLE[attrName];
}
