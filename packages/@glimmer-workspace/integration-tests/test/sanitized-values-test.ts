import type { SimpleElement } from '@glimmer/interfaces';
import { NS_SVG } from '@glimmer/constants/lib/dom';
import {
  hasURLScheme,
  protocolForUrl,
  requiresSanitization,
  sanitizeAttributeValue,
} from '@glimmer/runtime/lib/dom/sanitized-values';

function protocolFromURLConstructor(url: string): string {
  try {
    return new URL(url).protocol;
  } catch {
    return ':';
  }
}

function urlConstructorThrows(url: string): boolean {
  try {
    new URL(url);
    return false;
  } catch {
    return true;
  }
}

QUnit.module('[integration] sanitized values: URL protocol');

QUnit.test('values without a scheme', (assert) => {
  let values = [
    '',
    ' ',
    '/items/1',
    'items/1',
    '../items/1',
    '//example.com/items/1',
    '?page=1',
    '#top',
    '/items/1:2',
    'items/1?at=10:30',
    'items#a:b',
    ':javascript',
    '1abc:x',
    '+abc:x',
    'a b:c',
    'java script:alert(1)',
    'java\u0000script:alert(1)',
    '\u00a0javascript:alert(1)',
    '\u2028javascript:alert(1)',
    '\ufeffjavascript:alert(1)',
    'javascript&colon;alert(1)',
    '&#106;avascript:alert(1)',
  ];

  for (let value of values) {
    assert.false(hasURLScheme(value), `${JSON.stringify(value)} has no scheme`);
    assert.true(urlConstructorThrows(value), `new URL(${JSON.stringify(value)}) throws`);
    assert.strictEqual(protocolForUrl(value), ':', `protocol of ${JSON.stringify(value)}`);
  }
});

QUnit.test('values with a scheme', (assert) => {
  let values: Array<[string, string]> = [
    ['javascript:alert(1)', 'javascript:'],
    ['JAVASCRIPT:alert(1)', 'javascript:'],
    ['JaVaScRiPt:alert(1)', 'javascript:'],
    ['java\tscript:alert(1)', 'javascript:'],
    ['java\nscript:alert(1)', 'javascript:'],
    ['java\rscript:alert(1)', 'javascript:'],
    ['javascript\n:alert(1)', 'javascript:'],
    ['\tjava\tscript:alert(1)', 'javascript:'],
    [' javascript:alert(1)', 'javascript:'],
    ['\u0000javascript:alert(1)', 'javascript:'],
    ['\u0001 \u001fjavascript:alert(1)', 'javascript:'],
    ['vbscript:msgbox(1)', 'vbscript:'],
    ['VBScript:msgbox(1)', 'vbscript:'],
    ['data:text/html,<script>alert(1)</script>', 'data:'],
    ['https://example.com/items/1', 'https:'],
    ['https://example.com/a:b', 'https:'],
    ['mailto:someone@example.com', 'mailto:'],
    ['x-y.z+1:anything', 'x-y.z+1:'],
  ];

  for (let [value, protocol] of values) {
    assert.true(hasURLScheme(value), `${JSON.stringify(value)} has a scheme`);
    assert.strictEqual(protocolForUrl(value), protocol, `protocol of ${JSON.stringify(value)}`);
  }
});

QUnit.test('SVG script URL attributes block dangerous schemes and preserve HTTPS', (assert) => {
  let script = document.createElementNS(NS_SVG, 'script') as unknown as SimpleElement;
  let attrs = ['href', 'xlink:href'];

  for (let attribute of attrs) {
    assert.true(requiresSanitization(script.tagName, attribute, script.namespaceURI));
    assert.strictEqual(
      sanitizeAttributeValue(script, attribute, 'data:text/javascript,0'),
      'unsafe:data:text/javascript,0'
    );
    assert.strictEqual(
      sanitizeAttributeValue(script, attribute, 'javascript:alert(1)'),
      'unsafe:javascript:alert(1)'
    );
    assert.strictEqual(
      sanitizeAttributeValue(script, attribute, 'https://example.test/script.js'),
      'https://example.test/script.js'
    );
  }
});

QUnit.test('a scheme that new URL() rejects still gives the protocol ":"', (assert) => {
  assert.true(hasURLScheme('http:'));
  assert.strictEqual(protocolForUrl('http:'), ':');
});

QUnit.test('agrees with new URL() for every short string over a mixed alphabet', (assert) => {
  // Letters, scheme characters, characters the URL parser strips, and
  // characters it does not strip. Strings up to 4 characters cover every
  // transition of the scheme check.
  let alphabet = ['a', '1', '+', '-', '.', ':', '/', ' ', '\t', '\r', '\u0000', '\u001f', '\u00a0'];
  let current = [''];
  let checked = 0;
  let mismatches: string[] = [];

  for (let length = 0; length <= 4; length++) {
    let next: string[] = [];

    for (let value of current) {
      checked++;

      let expected = protocolFromURLConstructor(value);
      let actual = protocolForUrl(value);

      if (actual !== expected || (!hasURLScheme(value) && !urlConstructorThrows(value))) {
        mismatches.push(JSON.stringify(value));
      }

      if (length < 4) {
        for (let char of alphabet) next.push(value + char);
      }
    }

    current = next;
  }

  assert.strictEqual(checked, 30941, 'number of values checked');
  assert.deepEqual(mismatches, [], 'no value gives a different protocol');
});

QUnit.test('agrees with new URL() for longer generated strings', (assert) => {
  let alphabet = [
    'javascript',
    'java',
    'script',
    'data',
    ':',
    '//',
    '/',
    '?',
    '#',
    'x1',
    ' ',
    '\t',
    '\n',
    '\r',
    '\u0000',
    '\u0001',
    '\u001f',
    '\u00a0',
    '+',
  ];
  let mismatches: string[] = [];

  // A fixed linear congruential generator, so every run checks the same values.
  let seed = 12345;
  let random = (limit: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return seed % limit;
  };

  for (let i = 0; i < 5000; i++) {
    let length = 1 + random(8);
    let value = '';
    for (let j = 0; j < length; j++) value += alphabet[random(alphabet.length)];

    let expected = protocolFromURLConstructor(value);
    let actual = protocolForUrl(value);

    if (actual !== expected || (!hasURLScheme(value) && !urlConstructorThrows(value))) {
      mismatches.push(JSON.stringify(value));
    }
  }

  assert.deepEqual(mismatches, [], 'no value gives a different protocol');
});
