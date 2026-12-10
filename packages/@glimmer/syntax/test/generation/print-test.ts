import type { ASTv1 } from '@glimmer/syntax';

import { builders as b, preprocess as parse, print } from '@glimmer/syntax';

const { test } = QUnit;

let templates = [
  '<h1></h1>',
  '<h1 class="foo" id="title"></h1>',
  '<h1>Test</h1>',
  '<h1>{{model.title}}</h1>',
  '<h1>{{link-to "Foo" class="bar"}}</h1>',
  '<h1 class={{if foo "foo" "bar"}}>Test</h1>',
  '<h1 class={{color}}>Test</h1>',
  '<h1 class="{{if active "active" "inactive"}} foo">Test</h1>',
  '<p {{action "activate"}} {{someting foo="bar"}}>Test</p>',
  '<p>{{my-component submit=(action (mut model.name) (full-name model.firstName "Smith"))}}</p>',
  '<ul>{{#each foos as |foo index|}}\n  <li>{{foo}}: {{index}}</li>\n{{/each}}</ul>',
  '{{#if foo}}<p>{{foo}}</p>{{/if}}',
  '{{#if foo}}Foo{{else if bar}}Bar{{else}}Baz{{/if}}',
  '<Foo>{{bar}}</Foo>',
  '<Foo></Foo>',
  '<Foo />',
  '<Foo as |bar|>{{bar}}</Foo>',
  '{{#in-element this.someElement}}Content here{{/in-element}}',
  // components that *can* be void elements if lower-cased
  '<Area></Area>',
  '<Base></Base>',
  '<Br></Br>',
  '<Col></Col>',
  '<Command></Command>',
  '<Embed></Embed>',
  '<Hr></Hr>',
  '<Img></Img>',
  '<Input></Input>',
  '<Keygen></Keygen>',
  '<Link></Link>',
  '<Meta></Meta>',
  '<Param></Param>',
  '<Source></Source>',
  '<Track></Track>',
  '<Wbr></Wbr>',

  // void elements
  '<br>',
  '<br />',
  '<input disabled>',
  '<input disabled />',
  '<link>',

  // block-less components that *can* be void elements if lower-cased
  '<Area />',
  '<Base />',
  '<Br />',
  '<Col />',
  '<Command />',
  '<Embed />',
  '<Hr />',
  '<Img />',
  '<Input />',
  '<Keygen />',
  '<Link />',
  '<Meta />',
  '<Param />',
  '<Source />',
  '<Track />',
  '<Wbr />',

  // comments
  '<!-- foo -->',
  '<div {{!-- foo --}}></div>',
  '<div>{{!-- foo bar --}}<b></b></div>',
  '{{!-- {{foo-bar}} --}}',

  // literals
  '<Panel @arg={{"Foo"}}></Panel>',
  '<Panel @arg={{true}}></Panel>',
  '<Panel @arg={{5}}></Panel>',
  '{{panel arg="Foo"}}',
  '{{panel arg=true}}',
  '{{panel arg=5}}',

  // nested tags with indent
  '<div>\n  <p>Test</p>\n</div>',

  // attributes escaping
  '<h1 class="foo" id="title" data-a="&quot;Foo&nbsp;&amp;&nbsp;Bar&quot;"></h1>',
  '<h1 class="< &nbsp; {{if x "&" "<"}} &amp; &quot;">Test</h1>',
  '{{foo-bar placeholder="Choose a \\"thing\\""}}',
  '{{foo-bar placeholder="C:\\Users"}}',
  '{{foo-bar placeholder="a\\\\"b"}}',
  '{{foo-bar placeholder="line one\nline two"}}',

  // slash in path
  '{{namespace/foo "bar" baz="qux"}}',

  // unescaped
  '{{{unescaped}}}',

  // Comment in Angle Bracket component
  '<Foo {{!-- This is a comment --}} attribute></Foo>',

  // Empty string literal: arguments use ="" while attributes are valueless
  `<Hello @world="" data-foo />`,

  // escaped mustaches
  '\\{{escaped}}',
  '\\\\{{live}}',
  '\\\\\\{{live}}',
  '<p title="\\{{x}}">a \\{{y}} b</p>',
  '<p class="a \\{{x}} {{y}}">\\{{a}}\\{{b}} {{c}} \\{{d</p>',
  '{{#if x}}\\{{a}}{{else}}b\\\\{{/if}}',
  'a\\\\{{!-- c --}}',
  'a\\\\{{#if x}}b\\\\{{else if y}}c\\\\{{else}}d\\\\{{/if}}',
  '<div class="a\\\\{{x}}b&#123;{{y}}"></div>',
  '\\{{{{x}}',
  '{{#if x}}&#125;a{{else if y}}&#125;b{{else}}&#125;c{{/if}}&#125;',

  // a `}` after a comment needs no entity
  '{{!-- c --}}}',

  // segment literals
  '{{foo.[bar baz]}}',
  '{{foo.[bar.baz]}}',
  '{{array.[0]}}',
  '{{foo.[true]}}',
  '{{foo.[a\\]b]}}',
  '{{[foo bar]}}',
  '{{@[foo bar].baz}}',
  '<Foo @value={{this.list.[1]}} />',
  '{{foo.[this]}}',
  '{{this.[this]}}',
  '{{[else]}}',
  '{{foo.[else]}}',
  '{{[true] x}}',
  '{{[null].foo}}',
  '{{[1]}}',
  '{{{x}}}&#125;',
];

QUnit.module('[glimmer-syntax] Code generation', () => {
  function printTransform(template: string) {
    return print(parse(template));
  }

  templates.forEach((template) => {
    test(`${template} is stable when printed`, (assert) => {
      assert.strictEqual(printTransform(template), template);
    });
  });

  test('TextNode: chars escape - but do not match', (assert) => {
    assert.strictEqual(
      printTransform('&lt; &amp; &nbsp; &gt; &copy;2018'),
      '&lt; &amp; &nbsp; &gt; ©2018'
    );
  });

  test('Handlebars comment', (assert) => {
    assert.strictEqual(printTransform('{{! foo }}'), '{{!-- foo --}}');
  });

  test('segment literals that are plain IDs print without brackets', (assert) => {
    assert.strictEqual(printTransform('{{this.[foo]}}'), '{{this.foo}}');
  });

  /**
   * AST plugins that do not use the builders make nodes like this one.
   */
  test('a path with no head prints its original', (assert) => {
    let ast = parse('{{x}}');
    let mustache = ast.body[0] as ASTv1.MustacheStatement;

    mustache.path = {
      type: 'PathExpression',
      original: 'foo.bar',
      loc: mustache.path.loc,
    } as ASTv1.PathExpression;

    assert.strictEqual(print(ast), '{{foo.bar}}');
  });

  /**
   * `b.path('...')` reads `[...]` segments the same way the parser does,
   * so a built path and a parsed path print the same.
   */
  test('b.path() with segment literals matches the parsed path', (assert) => {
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
      let source = `{{${path}}}`;
      let built = b.path(path);
      let parsed = (parse(source).body[0] as ASTv1.MustacheStatement).path as ASTv1.PathExpression;

      assert.deepEqual(
        { head: built.head.original, tail: built.tail },
        { head: parsed.head.original, tail: parsed.tail },
        `${path}: same segments`
      );
      assert.strictEqual(print(b.mustache(built)), source, `${path}: prints back`);
    }
  });

  /**
   * These cases start from built nodes, the way a codemod calls print().
   *
   * Where each case comes from:
   * - plain source: only `a\` before a mustache (source `a\\{{x}}`)
   * - source with an HTML entity, parsed in the default mode:
   *   the cases that print `&#123;`, `&#125;`, or `&#92;`
   * - codemods and AST plugins that set `TextNode.chars`: all of them
   *
   * Codemod mode keeps entities as text,
   * so in v2 addon builds (`babel-plugin-ember-template-compilation`)
   * only codemods and AST plugins produce the entity cases.
   *
   * A single text node with `a\{{b` has no source form.
   * Parsing `a&#92;\{{b` gives two text nodes, not one.
   * So a source -> source check in `templates` cannot cover it.
   *
   * With no source to compare against, each case checks:
   * - the exact printed string
   * - that the printed string parses back to the same text and mustaches
   */
  test('text next to mustaches keeps its meaning', (assert) => {
    let x = () => b.mustache(b.path('x'));
    let cases: [ASTv1.Statement[], string][] = [
      /** source: `a\\{{x}}` */
      [[b.text('a\\'), x()], 'a\\\\{{x}}'],
      /** source: `a&#123;{{x}}` */
      [[b.text('a{'), x()], 'a&#123;{{x}}'],
      /** source: `{{x}}&#125;a` */
      [[x(), b.text('}a')], '{{x}}&#125;a'],
      /** source: none, codemods and AST plugins only */
      [[b.text('a\\{{b')], 'a&#92;\\{{b'],
      /** source: `a&#92;\{{b` */
      [[b.text('a\\'), b.text('{{b')], 'a&#92;\\{{b'],
      /** source: `\{{&#123;{{x}}` */
      [[b.text('{{{'), x()], '\\{{&#123;{{x}}'],
      /** source: none, codemods and AST plugins only */
      [[b.text('a{'), b.text('{b}}')], 'a\\{{b}}'],
      /** source: none, codemods and AST plugins only */
      [[b.text('a{'), b.text('{{b')], 'a\\{{{b'],
      /** source: none, codemods and AST plugins only */
      [[x(), b.text(''), b.text('}')], '{{x}}&#125;'],
    ];

    for (let [body, expected] of cases) {
      let printed = print(b.template(body));
      assert.strictEqual(printed, expected);
      assert.deepEqual(chars(parse(printed).body), chars(body), `${expected} parses back`);
    }
  });
});

/**
 * The text of each node, with adjacent text joined
 * and each mustache as its path.
 *
 * Built text nodes and parsed text nodes do not split the same way:
 *
 *   [text `a\{{b`] → prints `a&#92;\{{b` → parses as [text `a\`, text `{{b`]
 *
 * Joining adjacent text compares what renders, not how the nodes split.
 */
function chars(body: ASTv1.Statement[]): string[] {
  let result: string[] = [];
  let text = '';

  for (let node of body) {
    if (node.type === 'TextNode') {
      text += node.chars;
    } else if (node.type === 'MustacheStatement' && node.path.type === 'PathExpression') {
      if (text) {
        result.push(text);
      }
      text = '';
      result.push(`{{${node.path.original}}}`);
    }
  }

  if (text) {
    result.push(text);
  }
  return result;
}

QUnit.module('[glimmer-syntax] Code generation - source -> source', () => {
  function printTransform(template: string) {
    let ast = parse(template, {
      mode: 'codemod',
      parseOptions: { ignoreStandalone: true },
    });

    return print(ast, { entityEncoding: 'raw' });
  }

  function buildTest(template: string) {
    test(`${template} is stable when printed`, (assert) => {
      assert.strictEqual(printTransform(template), template);
    });
  }

  templates.forEach(buildTest);

  [
    // custom HTML Entities
    '&lt; &amp; &nbsp; &gt; &copy;2018',

    // whitespace control
    '\n{{~var~}}  ',
    '\n{{~#foo-bar~}} {{~else if x~}} {{~else~}} {{~/foo-bar~}}  ',

    // newlines after opening block
    '{{#each}}\n  <li> foo </li>\n{{/each}}',

    // "stand alone"
    ' {{#foo}}\n  {{bar}}\n {{/foo}}',

    `<span class="stampFont" style="font-family: 'stampfont'">&#xf000;</span>`,

    // preserves single quoting when it avoids introducing &quot;
    `<div class='He said "yes"'></div>`,
  ].forEach(buildTest);

  test('falls back to using entity encoding when necessary for correctness', (assert) => {
    let ast = parse(`<div class='transform-target'></div>`, {
      mode: 'codemod',
      parseOptions: { ignoreStandalone: true },
      plugins: {
        ast: [
          function (_env) {
            return {
              name: 'test',
              visitor: {
                TextNode(x) {
                  if (x.chars === 'transform-target') {
                    x.chars = 'He said "can\'t"';
                  }
                },
              },
            };
          },
        ],
      },
    });

    assert.strictEqual(
      print(ast, { entityEncoding: 'raw' }),
      `<div class="He said &quot;can't&quot;"></div>`
    );
  });
});

QUnit.module('[glimmer-syntax] Code generation - override', () => {
  test('can provide a custom options.override to be used', (assert) => {
    let ast = parse(`<FooBar @baz="qux" @derp="qux" />`);

    let actual = print(ast, {
      entityEncoding: 'transformed',

      override(ast) {
        if (ast.type === 'AttrNode' && ast.name === '@baz') {
          return '@baz="ZOMG!!!!"';
        }

        return;
      },
    });

    assert.strictEqual(actual, `<FooBar @baz="ZOMG!!!!" @derp="qux" />`);
  });

  test('maintains proper spacing when overriding hash', (assert) => {
    let ast = parse(`{{foo-bar blah=baz}}`);

    let actual = print(ast, {
      entityEncoding: 'transformed',

      override(ast) {
        if (ast.type === 'Hash') {
          return 'baz="ZOMG!!!!"';
        }

        return;
      },
    });

    assert.strictEqual(actual, `{{foo-bar baz="ZOMG!!!!"}}`);
  });

  test('maintains proper spacing when overriding empty hash', (assert) => {
    let ast = parse(`{{foo-bar derp blah=baz}}`);

    let actual = print(ast, {
      entityEncoding: 'transformed',

      override(ast) {
        if (ast.type === 'Hash') {
          return '';
        }

        return;
      },
    });

    assert.strictEqual(actual, `{{foo-bar derp}}`);
  });
});
