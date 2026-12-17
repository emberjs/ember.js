import type { Nullable, SimpleElement } from '@glimmer/interfaces';
import { NS_MATHML } from '@glimmer/constants/lib/dom';

import { isSafeString, normalizeStringValue } from '../dom/normalize';

const badProtocols = ['javascript:', 'vbscript:'];

const badTags = ['A', 'AREA', 'BODY', 'LINK', 'IMG', 'IFRAME', 'BASE', 'FORM', 'BUTTON', 'INPUT'];
const badTagsForDataURI = ['EMBED'];
const badTagsForDataProtocol = ['IFRAME', 'OBJECT'];

const badAttributes = ['href', 'src', 'background', 'action', 'formaction', 'xlink:href'];
const badAttributesForDataURI = ['src'];
const badAttributesForDataProtocol = ['src', 'data'];

// Any MathML element can be a link (Firefox follows `href` on them). The tag
// names are checked too because `createElement` puts a `<math>` inside an SVG
// `<foreignObject>`, `<desc>` or `<title>` in the HTML namespace, and after
// server rendering the browser parses it as MathML.
const badAttributesForMathML = ['href', 'xlink:href'];
// prettier-ignore
const mathMLTags = [
  'math', 'maction', 'annotation', 'annotation-xml', 'menclose', 'merror', 'mfenced', 'mfrac',
  'mglyph', 'mi', 'mlabeledtr', 'mmultiscripts', 'mn', 'mo', 'mover', 'mpadded', 'mphantom',
  'mprescripts', 'mroot', 'mrow', 'ms', 'mspace', 'msqrt', 'mstyle', 'msub', 'msubsup', 'msup',
  'mtable', 'mtd', 'mtext', 'mtr', 'munder', 'munderover', 'none', 'semantics',
];

// SVG `<animate>` and `<set>` can animate an `href`, so the URL is in these values.
// Matched by tag name in any namespace: `createElement` puts an `<svg>` inside
// `<foreignObject>` in the HTML namespace, and one inside `<mtext>` or
// `<annotation-xml encoding="text/html">` in the MathML namespace, but after
// server rendering the browser parses all of them as SVG.
const badTagsForAnimation = ['ANIMATE', 'SET'];
const badAttributesForAnimation = ['to', 'from', 'values'];

// Every attribute that one of the checks below can match. Most dynamic
// attributes are not in it, so they skip the tag-name checks.
const sanitizedAttributes = new Set([
  ...badAttributes,
  ...badAttributesForDataURI,
  ...badAttributesForDataProtocol,
  ...badAttributesForMathML,
  ...badAttributesForAnimation,
]);

function has(array: Array<string>, item: string): boolean {
  return array.indexOf(item) !== -1;
}

function checkURI(tagName: Nullable<string>, attribute: string): boolean {
  // SVG tagNames are case-preserved, so the SVG `<a>` element comes through as
  // lowercase `a` and never matches the uppercase `badTags` entries unless we
  // normalize first. The attribute name can likewise arrive camelCased (e.g.
  // `formAction`) when the template author writes it that way and it resolves to
  // a DOM property, so lower-case it before matching the lowercase lists.
  return (
    (tagName === null || has(badTags, tagName.toUpperCase())) &&
    has(badAttributes, attribute.toLowerCase())
  );
}

function checkDataURI(tagName: Nullable<string>, attribute: string): boolean {
  if (tagName === null) return false;
  return (
    has(badTagsForDataURI, tagName.toUpperCase()) &&
    has(badAttributesForDataURI, attribute.toLowerCase())
  );
}

function checkDataProtocol(tagName: Nullable<string>, attribute: string): boolean {
  if (tagName === null) return false;
  return (
    has(badTagsForDataProtocol, tagName.toUpperCase()) &&
    has(badAttributesForDataProtocol, attribute.toLowerCase())
  );
}

function checkMathML(
  tagName: Nullable<string>,
  namespaceURI: Nullable<SimpleElement['namespaceURI']>,
  attribute: string
): boolean {
  if (!has(badAttributesForMathML, attribute.toLowerCase())) return false;
  return namespaceURI === NS_MATHML || (tagName !== null && has(mathMLTags, tagName.toLowerCase()));
}

function checkAnimation(tagName: Nullable<string>, attribute: string): boolean {
  if (tagName === null) return false;
  return (
    has(badTagsForAnimation, tagName.toUpperCase()) &&
    has(badAttributesForAnimation, attribute.toLowerCase())
  );
}

export function requiresSanitization(
  tagName: Nullable<string>,
  attribute: string,
  namespaceURI: Nullable<SimpleElement['namespaceURI']> = null
): boolean {
  if (!sanitizedAttributes.has(attribute.toLowerCase())) return false;
  return (
    checkURI(tagName, attribute) ||
    checkDataURI(tagName, attribute) ||
    checkDataProtocol(tagName, attribute) ||
    checkMathML(tagName, namespaceURI, attribute) ||
    checkAnimation(tagName, attribute)
  );
}

function sanitizeURL(url: string): string {
  return has(badProtocols, protocolForUrl(url)) ? `unsafe:${url}` : url;
}

interface NodeUrlParseResult {
  protocol: string | null;
}

interface NodeUrlModule {
  parse(url: string): NodeUrlParseResult;
}

type WeirdUrl = { parse: (typeof URL)['parse'] } | typeof URL | undefined | null;

// The URL parser removes leading C0 control characters and spaces, and removes
// ASCII tab, LF and CR anywhere. A scheme is then an ASCII letter, followed by
// letters, digits, `+`, `-` or `.`, followed by `:`. Tab, LF and CR are allowed
// inside the scheme here because the parser would remove them.
// https://url.spec.whatwg.org/#concept-basic-url-parser
// eslint-disable-next-line no-control-regex
const URL_SCHEME = /^[\u0000-\u0020]*[a-zA-Z][a-zA-Z0-9+.\t\n\r-]*:/u;

/**
 * Whether the URL parser would find a scheme in `url`. Without one, `new URL(url)`
 * with no base URL throws.
 */
export function hasURLScheme(url: string): boolean {
  return URL_SCHEME.test(url);
}

function findProtocolForURL() {
  const weirdURL = URL as WeirdUrl;

  if (
    typeof weirdURL === 'object' &&
    weirdURL !== null &&
    // this is super annoying, TS thinks that URL **must** be a function so `URL.parse` check
    // thinks it is `never` without this `as unknown as any`

    typeof weirdURL.parse === 'function'
  ) {
    // In Ember-land the `fastboot` package sets the `URL` global to `require('url')`
    // ultimately, this should be changed (so that we can either rely on the natural `URL` global
    // that exists) but for now we have to detect the specific `FastBoot` case first
    //
    // a future version of `fastboot` will detect if this legacy URL setup is required (by
    // inspecting Ember version) and if new enough, it will avoid shadowing the `URL` global
    // constructor with `require('url')`.
    let nodeURL = weirdURL as NodeUrlModule;

    return (url: string) => {
      let protocol = null;

      if (typeof url === 'string') {
        // browsers strip ASCII tab/newline/CR from urls before navigating, so
        // `java\nscript:` runs as `javascript:`. `url.parse` keeps them and reports
        // a null protocol, slipping past the badProtocols check. Strip them here to
        // match the WHATWG `URL` parser used on the non-fastboot path.
        protocol = nodeURL.parse(url.replace(/[\t\n\r]/gu, '')).protocol;
      }

      return protocol === null ? ':' : protocol;
    };
  } else if (typeof weirdURL === 'function') {
    return (_url: string) => {
      // `new URL()` throws for every value without a scheme, and throwing is
      // much slower than this check. The result is the same as the `catch`.
      if (!hasURLScheme(_url)) {
        return ':';
      }

      try {
        let url = new weirdURL(_url);

        return url.protocol;
      } catch {
        // any non-fully qualified url string will trigger an error (because there is no
        // baseURI that we can provide; in that case we **know** that the protocol is
        // "safe" because it isn't specifically one of the `badProtocols` listed above
        // (and those protocols can never be the default baseURI)
        return ':';
      }
    };
  } else {
    throw new Error(`@glimmer/runtime needs a valid "globalThis.URL"`);
  }
}

let _protocolForUrlImplementation: typeof protocolForUrl | undefined;
export function protocolForUrl(url: string): string {
  if (!_protocolForUrlImplementation) {
    _protocolForUrlImplementation = findProtocolForURL();
  }
  return _protocolForUrlImplementation(url);
}

export function sanitizeAttributeValue(
  element: SimpleElement,
  attribute: string,
  value: unknown
): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (isSafeString(value)) {
    return value.toHTML();
  }

  const tagName = element.tagName;

  let str = normalizeStringValue(value);

  if (checkURI(tagName, attribute) || checkMathML(tagName, element.namespaceURI, attribute)) {
    let protocol = protocolForUrl(str);
    if (has(badProtocols, protocol)) {
      return `unsafe:${str}`;
    }
  }

  if (checkAnimation(tagName, attribute)) {
    // `values` is a `;`-separated list, and any item can become the href.
    return attribute.toLowerCase() === 'values'
      ? str.split(';').map(sanitizeURL).join(';')
      : sanitizeURL(str);
  }

  if (checkDataProtocol(tagName, attribute)) {
    let protocol = protocolForUrl(str);
    if (protocol === 'data:' || has(badProtocols, protocol)) {
      return `unsafe:${str}`;
    }
  }

  if (checkDataURI(tagName, attribute)) {
    return `unsafe:${str}`;
  }

  return str;
}
