import type { Nullable, SimpleElement } from '@glimmer/interfaces';
import { NS_MATHML, NS_SVG } from '@glimmer/constants/lib/dom';

import { isSafeString, normalizeStringValue } from '../dom/normalize';

const SCRIPT_PROTOCOLS = ['javascript:', 'vbscript:'];

interface UrlRule {
  // Uppercase tag names, or `'*'` for every element in `namespace`.
  tags: readonly string[] | '*';
  // Lowercase attribute names.
  attributes: readonly string[];
  // Protocols to neutralize, or `'*'` for every value.
  blocks: readonly string[] | '*';
  // Only match elements in this namespace. Without it, any namespace matches.
  namespace?: SimpleElement['namespaceURI'];
  // The rule also applies when the tag name is not known yet.
  matchesUnknownTag?: true;
  // Attributes whose value is a `;`-separated list of URLs.
  lists?: readonly string[];
}

// Every place where a dynamic value is treated as a URL that can run a script.
// This table is the only source: `requiresSanitization` and
// `sanitizeAttributeValue` both read it, so they can't disagree.
const URL_RULES: readonly UrlRule[] = [
  {
    tags: ['A', 'AREA', 'BODY', 'LINK', 'IMG', 'IFRAME', 'BASE', 'FORM', 'BUTTON', 'INPUT'],
    attributes: ['href', 'src', 'background', 'action', 'formaction', 'xlink:href'],
    blocks: SCRIPT_PROTOCOLS,
    matchesUnknownTag: true,
  },
  {
    tags: ['IFRAME', 'OBJECT'],
    attributes: ['src', 'data'],
    blocks: [...SCRIPT_PROTOCOLS, 'data:'],
  },
  {
    tags: ['EMBED'],
    attributes: ['src'],
    blocks: '*',
  },
  {
    // Any MathML element can be a link (Firefox follows `href` on them).
    namespace: NS_MATHML,
    tags: '*',
    attributes: ['href', 'xlink:href'],
    blocks: SCRIPT_PROTOCOLS,
    matchesUnknownTag: true,
  },
  {
    // SVG `<animate>` and `<set>` can animate an `href`, so the URL is in these values.
    namespace: NS_SVG,
    tags: ['ANIMATE', 'SET'],
    attributes: ['to', 'from', 'values'],
    blocks: SCRIPT_PROTOCOLS,
    lists: ['values'],
  },
];

// Most dynamic attributes are not in any rule, so one lookup is enough for them.
const RULES_BY_ATTRIBUTE = /*@__PURE__*/ groupByAttribute(URL_RULES);

function groupByAttribute(rules: readonly UrlRule[]): Map<string, UrlRule[]> {
  let byAttribute = new Map<string, UrlRule[]>();

  for (let rule of rules) {
    for (let attribute of rule.attributes) {
      let matches = byAttribute.get(attribute);
      if (matches) {
        matches.push(rule);
      } else {
        byAttribute.set(attribute, [rule]);
      }
    }
  }

  return byAttribute;
}

function matchesElement(
  rule: UrlRule,
  tagName: Nullable<string>,
  namespaceURI: Nullable<SimpleElement['namespaceURI']>
): boolean {
  if (rule.namespace !== undefined && rule.namespace !== namespaceURI) return false;
  if (tagName === null) return rule.matchesUnknownTag === true;
  // SVG tag names are case-preserved, so the SVG `<a>` element comes through as
  // lowercase `a` and has to be normalized first.
  return rule.tags === '*' || rule.tags.indexOf(tagName.toUpperCase()) !== -1;
}

export function requiresSanitization(
  tagName: Nullable<string>,
  attribute: string,
  namespaceURI: Nullable<SimpleElement['namespaceURI']> = null
): boolean {
  // The attribute name can arrive camelCased (e.g. `formAction`) when the
  // template author writes it that way and it resolves to a DOM property.
  let rules = RULES_BY_ATTRIBUTE.get(attribute.toLowerCase());
  return rules !== undefined && rules.some((rule) => matchesElement(rule, tagName, namespaceURI));
}

function isBlocked(rule: UrlRule, url: string): boolean {
  return rule.blocks === '*' || rule.blocks.indexOf(protocolForUrl(url)) !== -1;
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
        // a null protocol, slipping past the protocol check. Strip them here to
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
        // "safe" because it isn't specifically one of the `SCRIPT_PROTOCOLS` listed above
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

  if (value === false) return null;

  let str = normalizeStringValue(value);
  let name = attribute.toLowerCase();

  for (let rule of RULES_BY_ATTRIBUTE.get(name) ?? []) {
    if (!matchesElement(rule, element.tagName, element.namespaceURI)) continue;

    if (rule.lists !== undefined && rule.lists.indexOf(name) !== -1) {
      return str
        .split(';')
        .map((url) => (isBlocked(rule, url) ? `unsafe:${url}` : url))
        .join(';');
    }

    if (isBlocked(rule, str)) return `unsafe:${str}`;
  }

  return str;
}
