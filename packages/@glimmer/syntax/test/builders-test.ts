import type { ASTv1 } from '@glimmer/syntax';

import { builders as b, preprocess as parse } from '@glimmer/syntax';

import { buildElement } from './parser-node-test';
import { astEqual } from './support';

QUnit.module('[glimmer-syntax] AST Builders');

QUnit.test('element uses comments as loc when comments is not an array', () => {
  let actual = buildElement('div', ['loc', b.loc(1, 1, 1, 1)]);
  let expected = buildElement('div', ['loc', b.loc(1, 1, 1, 1)]);

  astEqual(actual, expected);
});

QUnit.test('b.path() reads segment literals the way the parser does', (assert) => {
  let paths = [
    'this.list.[1]',
    'array.[0]',
    'foo.[true]',
    'foo.[bar baz]',
    'foo.[bar.baz]',
    'foo.[a\\]b]',
    '[foo bar]',
    '@[foo bar].baz',
  ];

  for (let path of paths) {
    let built = b.path(path);
    let parsed = (parse(`{{${path}}}`).body[0] as ASTv1.MustacheStatement)
      .path as ASTv1.PathExpression;

    assert.deepEqual(
      { head: built.head.original, tail: built.tail },
      { head: parsed.head.original, tail: parsed.tail },
      path
    );
  }
});
