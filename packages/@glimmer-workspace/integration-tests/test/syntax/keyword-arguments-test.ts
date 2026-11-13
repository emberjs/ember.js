import { DEBUG } from '@glimmer/env';
import {
  jitSuite,
  preprocess,
  RenderTest,
  syntaxErrorFor,
  test,
} from '@glimmer-workspace/integration-tests';

const MODULE = 'test-module';

function loose(source: string): void {
  preprocess(source, { meta: { moduleName: MODULE } });
}

function strict(source: string): void {
  preprocess(source, { strictMode: true, locals: ['value'], meta: { moduleName: MODULE } });
}

class EachSyntaxErrors extends RenderTest {
  static suiteName = 'each keyword syntax errors';

  @test
  '{{#each}} throws if it received a named argument other than `key`'() {
    this.assert.throws(
      () => loose('{{#each this.items index=1 as |item|}}{{item}}{{/each}}'),
      syntaxErrorFor(
        "{{#each}} can only receive the 'key' named parameter, received index",
        'index=1',
        MODULE,
        1,
        19
      )
    );
    this.assert.throws(
      () => loose('{{#each this.items key="id" index=1 last=2 as |item|}}{{item}}{{/each}}'),
      syntaxErrorFor(
        "{{#each}} can only receive the 'key' named parameter, received index, last",
        'key="id" index=1 last=2',
        MODULE,
        1,
        19
      )
    );
  }

  // The collection is wrapped in a call that has no place in the source, so the
  // code the error shows starts where the template does.
  @test
  '{{#each}} throws if it received more than one positional argument'() {
    this.assert.throws(
      () => loose('<p>{{#each this.items this.more as |item|}}{{item}}{{/each}}</p>'),
      syntaxErrorFor(
        '{{#each}} can only receive one positional parameter, the collection being iterated. Received 2 parameters',
        '<p>{{#each this.items this.more',
        MODULE,
        1,
        0
      )
    );
  }

  @test
  '{{#each}} throws if it received no argument'() {
    // Ember's `transform-each-track-array` runs before the keyword's own
    // validation and fails on the missing argument: its assertion in
    // development, a TypeError in production.
    this.assert.throws(() => loose('{{#each}}{{/each}}'));
  }

  @test
  '{{#each-in}} throws if it received no argument'() {
    this.assert.throws(
      () => loose('<p>{{#each-in}}{{/each-in}}</p>'),
      syntaxErrorFor(
        '{{#each-in}} requires an object to be passed as its first positional parameter, did not receive any parameters',
        '{{#each-in}}{{/each-in}}',
        MODULE,
        1,
        3
      )
    );
  }

  @test
  '{{#each-in}} throws as the {{#each}} it is compiled to'() {
    this.assert.throws(
      () => loose('{{#each-in this.object this.other as |key value|}}{{key}}{{/each-in}}'),
      syntaxErrorFor(
        '{{#each}} can only receive one positional parameter, the collection being iterated. Received 2 parameters',
        '{{#each-in this.object this.other',
        MODULE,
        1,
        0
      )
    );
    this.assert.throws(
      () => loose('{{#each-in this.object sort=true as |key value|}}{{key}}{{/each-in}}'),
      syntaxErrorFor(
        "{{#each}} can only receive the 'key' named parameter, received sort",
        'sort=true',
        MODULE,
        1,
        23
      )
    );
  }

  @test
  'an {{#each}} with a collection and a key compiles'() {
    loose('{{#each this.items key="id" as |item|}}{{item}}{{else}}none{{/each}}');
    loose('{{#each-in this.object key="@identity" as |key value|}}{{key}}{{value}}{{/each-in}}');
    this.assert.ok(true);
  }
}

jitSuite(EachSyntaxErrors);

class LetSyntaxErrors extends RenderTest {
  static suiteName = 'let keyword syntax errors';

  @test
  '{{#let}} throws if it received named arguments'() {
    this.assert.throws(
      () => loose('{{#let this.value other=1 as |value|}}{{value}}{{/let}}'),
      syntaxErrorFor(
        '{{#let}} cannot receive named parameters, received other',
        'other=1',
        MODULE,
        1,
        18
      )
    );
  }

  @test
  '{{#let}} throws if it received no argument'() {
    this.assert.throws(
      () => loose('{{#let}}{{/let}}'),
      syntaxErrorFor(
        '{{#let}} requires at least one value as its first positional parameter, did not receive any parameters',
        '',
        MODULE,
        1,
        6
      )
    );
  }

  @test
  '{{#let}} throws if it has an {{else}} block'() {
    this.assert.throws(
      () => loose('{{#let this.value this.other as |value other|}}{{value}}{{else}}none{{/let}}'),
      syntaxErrorFor(
        '{{#let}} cannot receive an {{else}} block',
        'this.value this.other',
        MODULE,
        1,
        7
      )
    );
  }
}

jitSuite(LetSyntaxErrors);

class InElementSyntaxErrors extends RenderTest {
  static suiteName = 'in-element keyword syntax errors';

  @test
  '{{#in-element}} throws if it received a `guid`'() {
    this.assert.throws(
      () => loose('{{#in-element this.element guid="id"}}content{{/in-element}}'),
      syntaxErrorFor('Cannot pass `guid` to `{{#in-element}}`', '"id"', MODULE, 1, 32)
    );
  }

  @test
  '{{#in-element}} throws if it received no destination'() {
    this.assert.throws(
      () => loose('{{#in-element}}content{{/in-element}}'),
      syntaxErrorFor(
        '{{#in-element}} requires a target element as its first positional parameter',
        '',
        MODULE,
        1,
        13
      )
    );
    this.assert.throws(
      () => loose('{{#in-element insertBefore=null}}content{{/in-element}}'),
      syntaxErrorFor(
        '{{#in-element}} requires a target element as its first positional parameter',
        ' insertBefore=null',
        MODULE,
        1,
        13
      )
    );
  }
}

jitSuite(InElementSyntaxErrors);

class LogAndDebuggerSyntaxErrors extends RenderTest {
  static suiteName = 'log and debugger keyword syntax errors';

  @test
  'log throws if it received named arguments'() {
    this.assert.throws(
      () => loose('<p>{{log this.value level="warn"}}</p>'),
      syntaxErrorFor(
        '(log) does not take any named arguments',
        '{{log this.value level="warn"}}',
        MODULE,
        1,
        3
      )
    );
    this.assert.throws(
      () => loose('{{#if (log this.value level="warn")}}yes{{/if}}'),
      syntaxErrorFor(
        '(log) does not take any named arguments',
        '(log this.value level="warn")',
        MODULE,
        1,
        6
      )
    );
  }

  @test
  '{{debugger}} throws if it received arguments'() {
    this.assert.throws(
      () => loose('{{debugger when=true}}'),
      syntaxErrorFor(
        'debugger does not take any named arguments',
        '{{debugger when=true}}',
        MODULE,
        1,
        0
      )
    );
    this.assert.throws(
      () => loose('{{debugger this.value}}'),
      syntaxErrorFor(
        'debugger does not take any positional arguments',
        '{{debugger this.value}}',
        MODULE,
        1,
        0
      )
    );
    this.assert.throws(
      () => loose('{{debugger this.value when=true}}'),
      syntaxErrorFor(
        'debugger does not take any positional arguments',
        '{{debugger this.value when=true}}',
        MODULE,
        1,
        0
      )
    );
  }
}

jitSuite(LogAndDebuggerSyntaxErrors);

function withoutDefinition(type: string, code: string, column: number): Error {
  return syntaxErrorFor(
    `(${type}) requires a ${type} definition or identifier as its first positional parameter, did not receive any parameters.`,
    code,
    MODULE,
    1,
    column
  );
}

class DefinitionSyntaxErrors extends RenderTest {
  static suiteName = 'component, helper and modifier keyword syntax errors';

  @test
  'the component keyword throws without a definition'() {
    this.assert.throws(() => loose('{{component}}'), withoutDefinition('component', '', 11));
    this.assert.throws(
      () => loose('{{#component}}{{/component}}'),
      withoutDefinition('component', '', 12)
    );
    this.assert.throws(
      () => loose('{{#let (component) as |Definition|}}<Definition />{{/let}}'),
      withoutDefinition('component', '', 17)
    );
    this.assert.throws(
      () => loose('{{component title="none"}}'),
      withoutDefinition('component', ' title="none"', 11)
    );
  }

  @test
  'the helper and modifier keywords throw without a definition in a strict-mode template'() {
    this.assert.throws(() => strict('{{helper}}'), withoutDefinition('helper', '', 8));
    this.assert.throws(
      () => strict('{{#let (helper) as |definition|}}{{definition}}{{/let}}'),
      withoutDefinition('helper', '', 14)
    );
    this.assert.throws(
      () => strict('{{#let (modifier) as |definition|}}<p {{definition}}></p>{{/let}}'),
      withoutDefinition('modifier', '', 16)
    );
  }

  // In development, Ember's `transform-resolutions` asserts on the keyword
  // before its own validation runs.
  @test
  'the helper and modifier keywords throw without a definition in a loose-mode template'() {
    this.assert.throws(
      () => loose('{{helper}}'),
      DEBUG
        ? /The helper keyword requires at least one positional arguments/u
        : withoutDefinition('helper', '', 8)
    );
    this.assert.throws(
      () => loose('{{#let (modifier) as |definition|}}<p {{definition}}></p>{{/let}}'),
      DEBUG
        ? /The modifier keyword requires at least one positional arguments/u
        : withoutDefinition('modifier', '', 16)
    );
  }

  @test
  'the helper and modifier keywords throw for a literal in a strict-mode template'() {
    this.assert.throws(
      () => strict('{{helper "name"}}'),
      syntaxErrorFor(
        '(helper) cannot resolve string values, you must pass a helper definition directly',
        '{{helper "name"}}',
        MODULE,
        1,
        0
      )
    );
    this.assert.throws(
      () => strict('{{#let (helper 1) as |definition|}}{{definition}}{{/let}}'),
      syntaxErrorFor(
        '(helper) cannot resolve string values, you must pass a helper definition directly',
        '(helper 1)',
        MODULE,
        1,
        7
      )
    );
    this.assert.throws(
      () => strict('{{#let (modifier "name") as |definition|}}<p {{definition}}></p>{{/let}}'),
      syntaxErrorFor(
        '(modifier) cannot resolve string values, you must pass a modifier definition directly',
        '(modifier "name")',
        MODULE,
        1,
        7
      )
    );
  }

  @test
  'the keywords compile with a definition'() {
    strict('{{#let (helper value 1) (modifier value 1) (component value) as |a b C|}}{{/let}}');
    loose('{{#let (helper "name") (modifier "name") (component "name") as |a b C|}}{{/let}}');
    this.assert.ok(true);
  }
}

jitSuite(DefinitionSyntaxErrors);

class ElementSyntaxErrors extends RenderTest {
  static suiteName = 'element block params syntax errors';

  @test
  'an element throws if it has block params'() {
    this.assert.throws(
      () => loose('<div as |value|></div>'),
      syntaxErrorFor(
        'Unexpected block params in <div>: simple elements cannot have block params',
        '<div as |value|></div>',
        MODULE,
        1,
        0
      )
    );
    this.assert.throws(
      () => loose('<p>text</p><section><my-element as |value|>{{value}}</my-element></section>'),
      syntaxErrorFor(
        'Unexpected block params in <my-element>: simple elements cannot have block params',
        '<my-element as |value|>{{value}}</my-element>',
        MODULE,
        1,
        20
      )
    );
    this.assert.throws(
      () => strict('<div as |item|></div>'),
      syntaxErrorFor(
        'Unexpected block params in <div>: simple elements cannot have block params',
        '<div as |item|></div>',
        MODULE,
        1,
        0
      )
    );
  }

  @test
  'a tag that names a value takes block params'() {
    strict('<value as |item|>{{item}}</value>');
    loose('{{#let this.component as |inner|}}<inner as |item|>{{item}}</inner>{{/let}}');
    loose('<this.component as |item|>{{item}}</this.component>');
    loose('<@component as |item|>{{item}}</@component>');
    this.assert.ok(true);
  }
}

jitSuite(ElementSyntaxErrors);
