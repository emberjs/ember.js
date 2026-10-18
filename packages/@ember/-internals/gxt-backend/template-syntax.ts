/**
 * The syntax of a template that Glimmer checks when it compiles one, as far as
 * the compat backend checks it too: the scope walk of a parsed template, and
 * the uses of a keyword and of a named block Glimmer rejects.
 *
 * This module imports nothing. The compat runtime compile runs the checks on
 * the templates it compiles (ast-transforms.ts `gxtKeywordAssert`); it gets
 * them with the runtime compiler (runtime-compiler-install.ts), so an app that
 * compiles no template at runtime ships none of them. The build runs them on
 * the templates the gxt compiler compiles at build time
 * (scripts/gxt-template-checks.mjs).
 */

// ── Lexical scope ──────────────────────────────────────────────────────────
// A template's names are scoped as Glimmer scopes them: a block statement's
// params cover its block (and its `{{else}}` block's params that block), an
// element's params cover its children but not its attributes or modifiers,
// and the nearest binder of a name wins. A path head or a component tag that
// no block param in scope binds is a free variable: a lexical (strict mode)
// value, a keyword, or a name the runtime resolves.

/**
 * What `walkTemplateScopes` calls. `bound(name)` is whether a block param named
 * `name` is in scope at the node.
 */
export interface TemplateScopeVisitor {
  /**
   * The params (the parsed `VarHead`s) of a block or element, once their names
   * are in scope. A rename of a param here does not change what `bound` says:
   * the scope keeps the names as written.
   */
  binder?(params: any[]): void;
  /** A block statement, before its path and arguments are walked. */
  block?(node: any, bound: (name: string) => boolean): void;
  /** An element, before its attributes: its tag reads the enclosing scope. */
  element?(node: any, bound: (name: string) => boolean): void;
  /**
   * A mustache (content, an attribute value or a part of a quoted one), before
   * its path and arguments are walked. `attr` is the attribute whose value
   * holds it; content has none.
   */
  mustache?(node: any, bound: (name: string) => boolean, attr?: any): void;
  /** A sub-expression, before its path and arguments are walked. */
  subexpression?(node: any, bound: (name: string) => boolean): void;
  /** A path expression: a path head, an argument, an attribute value. */
  path?(node: any, bound: (name: string) => boolean): void;
}

/** Walks the statements of a parsed template, tracking its block params. */
export function walkTemplateScopes(template: any, visitor: TemplateScopeVisitor): void {
  const frames: string[][] = [];
  const bound = (name: string): boolean => frames.some((names) => names.includes(name));
  const inScopeOf = (binder: any, walk: () => void): void => {
    const params: any[] = binder.params ?? [];
    frames.push(params.map((param) => param.name as string));
    visitor.binder?.(params);
    walk();
    frames.pop();
  };
  const expression = (node: any): void => {
    if (node.type === 'PathExpression') {
      visitor.path?.(node, bound);
    } else if (node.type === 'SubExpression') {
      visitor.subexpression?.(node, bound);
      call(node);
    }
  };
  // A mustache, sub-expression, block statement or modifier: its path and arguments.
  const call = (node: any): void => {
    expression(node.path);
    for (const param of node.params) expression(param);
    for (const pair of node.hash.pairs) expression(pair.value);
  };
  const mustache = (node: any, attr?: any): void => {
    visitor.mustache?.(node, bound, attr);
    call(node);
  };
  const statements = (body: any[]): void => {
    for (const node of body) {
      switch (node.type) {
        case 'MustacheStatement':
          mustache(node);
          break;
        case 'BlockStatement':
          visitor.block?.(node, bound);
          call(node);
          inScopeOf(node.program, () => statements(node.program.body));
          if (node.inverse) inScopeOf(node.inverse, () => statements(node.inverse.body));
          break;
        case 'ElementNode':
          visitor.element?.(node, bound);
          for (const attr of node.attributes) {
            const value = attr.value;
            if (value.type === 'MustacheStatement') mustache(value, attr);
            if (value.type === 'ConcatStatement') {
              for (const part of value.parts) {
                if (part.type === 'MustacheStatement') mustache(part, attr);
              }
            }
          }
          for (const modifier of node.modifiers) call(modifier);
          inScopeOf(node, () => statements(node.children));
          break;
        // Text and comments name nothing.
      }
    }
  };
  statements(template.body);
}

export function isUpperCaseName(name: string): boolean {
  const first = name.charAt(0);
  return first === first.toUpperCase() && first !== first.toLowerCase();
}

// Where a keyword heads a statement or an expression (`KEYWORDS_TYPES` of
// @glimmer/syntax lib/keywords.ts): C, a call (`(k)`, or an attribute's `{{k …}}`
// with arguments); A, content (`{{k}}`); B, a block (`{{#k}}`); M, a modifier
// (`<p {{k}}>`).
const _GXT_KEYWORD_USES: Readonly<Record<string, string | undefined>> = {
  // No prototype: a name like `constructor` is no keyword.
  __proto__: null as never,
  component: 'CAB',
  debugger: 'A',
  'each-in': 'B',
  each: 'B',
  'has-block-params': 'CA',
  'has-block': 'CA',
  helper: 'CA',
  if: 'CAB',
  'in-element': 'B',
  let: 'B',
  log: 'CA',
  modifier: 'CM',
  mount: 'A',
  mut: 'CA',
  outlet: 'A',
  readonly: 'CA',
  unbound: 'CA',
  unless: 'CAB',
  yield: 'A',
};
// What Glimmer calls each use, and the example it gives of it.
const _GXT_KEYWORD_USE: Readonly<Record<string, [string, (name: string) => string]>> = {
  C: ['a call expression', (name) => `- As an expression, as in: (${name})`],
  A: ['an append statement', (name) => `- As an append statement, as in: {{${name}}}`],
  B: ['a block statement', (name) => `- As a block statement, as in: {{#${name}}}{{/${name}}}`],
  M: ['a modifier', (name) => `- As a modifier, as in: <div {{${name}}}></div>`],
};

/** What `templateSyntaxFindings` found in a template. */
export interface TemplateSyntaxFindings {
  // The syntax error Glimmer reports: its message and source span. `pass` is
  // the compiler pass that reports it (-1, Ember's plugins; 0, reading the
  // template; 1, its keywords), the earliest pass wins.
  syntaxError: { message: string; loc: unknown; pass: number } | null;
  // The first `helper` or `modifier` keyword without a positional argument in
  // a loose-mode template, in development builds.
  keywordWithoutDefinition: { name: string; loc: unknown } | null;
}

/**
 * The uses of a keyword and of a named block that Glimmer rejects when it
 * compiles a template, as syntax errors, in a strict-mode and in a loose-mode
 * template alike, found on the parsed template (an ASTv1 `Template`, read
 * only). A keyword is the name only while nothing binds it: a block param or a
 * name of the template's scope (`scopeNames`) of that name is a value. Returns
 * the error Glimmer reports (the first one of its earliest pass), with
 * Glimmer's message and the source span of its code frame.
 *
 * Named blocks (@glimmer/syntax lib/v2/normalize.ts, the `Children` classes):
 *   - `<:foo>` at the top level of a template, in a `{{#block}}` or its
 *     `{{else}}`, in an HTML element or in another named block;
 *   - a component with named blocks and other content, or block params, or two
 *     blocks of one name, or both `<:else>` and `<:inverse>`;
 *   - a named block that is self-closing, has a name that does not start with
 *     a lowercase letter, or has attributes, arguments or modifiers.
 *
 * Keywords (@glimmer/compiler lib/passes/1-normalization/keywords):
 *   - a keyword where the template language has no such use of it
 *     (`_GXT_KEYWORD_USES`): `{{#yield}}`, `{{each}}`, `(outlet)`,
 *     `<p {{if}}>`;
 *   - `{{#if}}` and `{{#unless}}` with named arguments, or without exactly one
 *     positional argument; `{{if}}`, `(if)`, `{{unless}}` and `(unless)` with
 *     named arguments, or without two or three positional ones;
 *   - `has-block` and `has-block-params` with named arguments, with more than
 *     one positional argument, or with one that is not a string literal;
 *   - `{{yield}}` with a named argument other than `to`, or with a `to` that is
 *     not a string literal;
 *   - `{{#each}}` (block.ts) with a named argument other than `key`, with more
 *     than one positional argument, or with none; `{{#each-in}}`, which Ember
 *     compiles to `{{#each}}`, alike;
 *   - `{{#let}}` (block.ts) with named arguments, without a positional one, or
 *     with an `{{else}}` block;
 *   - `{{#in-element}}` (block.ts) with a `guid` argument, or without a
 *     positional one;
 *   - `log` (utils/log.ts) with named arguments, and `{{debugger}}`
 *     (append.ts) with any argument;
 *   - `component`, `helper` and `modifier` (utils/curry.ts) without a
 *     positional argument; `helper` and `modifier` with a literal as the
 *     definition, where Ember does not resolve it by name (a strict-mode
 *     template; in a loose-mode one, a literal that is not a string, in
 *     production builds).
 *
 * Elements (@glimmer/syntax lib/v2/normalize.ts, `assertElement`): block
 * params on an HTML element (`<div as |x|>`).
 *
 * Ember's own (@ember/template-compiler lib/plugins/
 * transform-each-in-into-each.ts): `{{#each-in}}` without a positional
 * argument, a syntax error of the plugin, which runs before Glimmer reads the
 * template.
 *
 * A `helper` or a `modifier` keyword without a positional argument, as content
 * or as a call, is the assertion of Ember's `transform-resolutions` plugin for
 * a loose-mode template, in development builds (`development`): returned
 * apart (`keywordWithoutDefinition`), for the caller to make the assertion
 * before it throws the syntax error, as the plugin runs before Glimmer's
 * keywords do.
 */
export function templateSyntaxFindings(
  template: any,
  options: {
    scopeNames: ReadonlySet<string> | null;
    strictMode: boolean;
    development: boolean;
  }
): TemplateSyntaxFindings {
  type Bound = (name: string) => boolean;
  const found: TemplateSyntaxFindings = { syntaxError: null, keywordWithoutDefinition: null };
  const record = (pass: number, message: string, loc: unknown): void => {
    const error = found.syntaxError;
    if (error === null || pass < error.pass) found.syntaxError = { message, loc, pass };
  };
  const inScope = (name: string, bound: Bound): boolean =>
    bound(name) || Boolean(options.scopeNames?.has(name));

  const isNamedBlock = (node: any): boolean => node.type === 'ElementNode' && node.tag[0] === ':';
  const namedBlocksOf = (children: any[]): string[] =>
    children.filter(isNamedBlock).map((node) => node.tag.slice(1));
  // A `{{#block}}` or its `{{else}}` holds no named block.
  const blockBody = (block: any, path: any): void => {
    const [first] = namedBlocksOf(block.body);
    if (first === undefined) return;
    record(
      0,
      `Unexpected named block <:${first}> inside {{#${path.original ?? ''}}} block: named blocks must be direct children of a component invocation and cannot be nested inside other blocks`,
      block.loc
    );
  };
  const element = (node: any, bound: Bound): void => {
    const tag: string = node.tag;
    const blocks = namedBlocksOf(node.children);
    if (tag[0] === ':') {
      const name = tag.slice(1);
      const first = name.charAt(0);
      if (node.selfClosing) {
        record(
          0,
          `<:${name}/> is not a valid named block: named blocks cannot be self-closing`,
          node.loc
        );
      } else if (blocks.length > 0) {
        record(
          0,
          `Unexpected named block inside <:${name}> named block: named blocks cannot contain nested named blocks`,
          node.loc
        );
      } else if (first !== first.toLowerCase() || first === first.toUpperCase()) {
        record(
          0,
          `<:${name}> is not a valid named block, and named blocks must begin with a lowercase letter`,
          node.loc
        );
      } else if (node.attributes.length > 0 || node.modifiers.length > 0) {
        record(
          0,
          `named block <:${name}> cannot have attributes, arguments, or modifiers`,
          node.loc
        );
      }
      return;
    }
    const head = tag.split('.')[0]!;
    const isElement = !(
      head[0] === '@' ||
      head === 'this' ||
      inScope(head, bound) ||
      isUpperCaseName(head)
    );
    if (isElement && (node.blockParams ?? []).length > 0) {
      record(
        0,
        `Unexpected block params in <${tag}>: simple elements cannot have block params`,
        node.loc
      );
      return;
    }
    if (blocks.length === 0) return;
    if (isElement) {
      // Glimmer's message for one named block names `<:foo>`, whatever the
      // block is called.
      record(
        0,
        blocks.length === 1
          ? `Unexpected named block <:foo> inside <${tag}> HTML element`
          : `Unexpected named blocks inside <${tag}> HTML element (${blocks.map((name) => `<:${name}>`).join(', ')})`,
        node.loc
      );
      return;
    }
    const hasContent = (node.children as any[]).some(
      (child) =>
        !isNamedBlock(child) &&
        child.type !== 'MustacheCommentStatement' &&
        child.type !== 'CommentStatement' &&
        !(child.type === 'TextNode' && /^\s*$/u.test(child.chars))
    );
    if (hasContent) {
      record(
        0,
        `Unexpected content inside <${tag}> component invocation: when using named blocks, the tag cannot contain other content`,
        node.loc
      );
      return;
    }
    if ((node.params ?? []).length > 0) {
      record(
        0,
        `Unexpected block params list on <${tag}> component invocation: when passing named blocks, the invocation tag cannot take block params`,
        node.loc
      );
      return;
    }
    const seen = new Set<string>();
    for (const name of blocks) {
      if (seen.has(name)) {
        record(
          0,
          `Component had two named blocks with the same name, \`<:${name}>\`. Only one block with a given name may be passed`,
          node.loc
        );
        return;
      }
      if ((name === 'inverse' && seen.has('else')) || (name === 'else' && seen.has('inverse'))) {
        record(
          0,
          `Component has both <:else> and <:inverse> block. <:inverse> is an alias for <:else>`,
          node.loc
        );
        return;
      }
      seen.add(name);
    }
  };

  // The keyword that heads a mustache, a block, a call or a modifier.
  const keywordOf = (node: any, bound: Bound): string | null => {
    const path = node.path;
    if (path.type !== 'PathExpression' || path.head.type !== 'VarHead') return null;
    const name: string = path.head.name;
    if (path.tail.length > 0 || inScope(name, bound) || !_GXT_KEYWORD_USES[name]) return null;
    return name;
  };
  const ifUnless = (name: string, node: any, use: string): void => {
    const named: string[] = node.hash.pairs.map((pair: any) => pair.key);
    const count: number = node.params.length;
    const [whenTrue, whenFalse] = name === 'if' ? ['true', 'false'] : ['false', 'true'];
    if (use === 'B') {
      if (named.length > 0) {
        record(
          1,
          `{{#${name}}} cannot receive named parameters, received ${named.join(', ')}`,
          node.loc
        );
      } else if (count > 1) {
        record(
          1,
          `{{#${name}}} can only receive one positional parameter in block form, the conditional value. Received ${count} parameters`,
          node.loc
        );
      } else if (count === 0) {
        record(
          1,
          `{{#${name}}} requires a condition as its first positional parameter, did not receive any parameters`,
          node.loc
        );
      }
      return;
    }
    const atLeastTwo = `When used inline, (${name}) requires at least two parameters 1. the condition that determines the state of the (${name}), and 2. the value to return if the condition is ${whenTrue}.`;
    if (named.length > 0) {
      record(
        1,
        `(${name}) cannot receive named parameters, received ${named.join(', ')}`,
        node.loc
      );
    } else if (count === 0) {
      record(1, `${atLeastTwo} Did not receive any parameters`, node.loc);
    } else if (count === 1) {
      record(1, `${atLeastTwo} Received only one parameter, the condition`, node.loc);
    } else if (count > 3) {
      record(
        1,
        `When used inline, (${name}) can receive a maximum of three positional parameters 1. the condition that determines the state of the (${name}), 2. the value to return if the condition is ${whenTrue}, and 3. the value to return if the condition is ${whenFalse}. Received ${count} parameters`,
        node.loc
      );
    }
  };
  // The span Glimmer gives the arguments of a call that has no positional one:
  // from the end of its path to the end of its named arguments.
  const argumentsSpan = (node: any): unknown => {
    const start = node.path.loc.end;
    return { start, end: node.hash.pairs.length > 0 ? node.hash.loc.end : start };
  };
  const eachArguments = (name: string, node: any): void => {
    const others: string[] = node.hash.pairs
      .map((pair: any) => pair.key)
      .filter((key: string) => key !== 'key');
    const count: number = node.params.length;
    if (name === 'each-in' && count === 0) {
      record(
        -1,
        `{{#each-in}} requires an object to be passed as its first positional parameter, did not receive any parameters`,
        node.loc
      );
    } else if (others.length > 0) {
      record(
        1,
        `{{#each}} can only receive the 'key' named parameter, received ${others.join(', ')}`,
        node.hash.loc
      );
    } else if (count > 1) {
      // Ember's plugins wrap the collection in a call that has no place in the
      // source (`-track-array`, `-each-in`), so the span of the positional
      // arguments starts where the template does.
      record(
        1,
        `{{#each}} can only receive one positional parameter, the collection being iterated. Received ${count} parameters`,
        { start: { line: 1, column: 0 }, end: node.params[count - 1].loc.end }
      );
    } else if (count === 0) {
      record(
        1,
        `{{#each}} requires an iterable value to be passed as its first positional parameter, did not receive any parameters`,
        argumentsSpan(node)
      );
    }
  };
  const letArguments = (node: any): void => {
    const named: string[] = node.hash.pairs.map((pair: any) => pair.key);
    const count: number = node.params.length;
    if (named.length > 0) {
      record(
        1,
        `{{#let}} cannot receive named parameters, received ${named.join(', ')}`,
        node.hash.loc
      );
    } else if (count === 0) {
      const end = node.path.loc.end;
      record(
        1,
        `{{#let}} requires at least one value as its first positional parameter, did not receive any parameters`,
        { start: end, end }
      );
    } else if (node.inverse) {
      record(1, `{{#let}} cannot receive an {{else}} block`, {
        start: node.params[0].loc.start,
        end: node.params[count - 1].loc.end,
      });
    }
  };
  const inElementArguments = (node: any): void => {
    const guid = node.hash.pairs.find((pair: any) => pair.key === 'guid');
    if (guid !== undefined) {
      record(1, `Cannot pass \`guid\` to \`{{#in-element}}\``, guid.value.loc);
    } else if (node.params.length === 0) {
      record(
        1,
        `{{#in-element}} requires a target element as its first positional parameter`,
        argumentsSpan(node)
      );
    }
  };
  // `component`, `helper` and `modifier`, which take a definition.
  const definitionArguments = (name: string, node: any): void => {
    const definition = node.params[0];
    if (definition === undefined) {
      record(
        1,
        `(${name}) requires a ${name} definition or identifier as its first positional parameter, did not receive any parameters.`,
        argumentsSpan(node)
      );
    } else if (
      name !== 'component' &&
      definition.type.endsWith('Literal') &&
      // Ember resolves a string by name in a loose-mode template, and wraps
      // what is no string in a check, in development builds
      // (transform-resolutions.ts).
      (options.strictMode || (!options.development && definition.type !== 'StringLiteral'))
    ) {
      record(
        1,
        `(${name}) cannot resolve string values, you must pass a ${name} definition directly`,
        node.loc
      );
    }
  };
  // A mustache, block, call or modifier, and the `use` its position makes of a
  // keyword at its head.
  const invocation = (node: any, bound: Bound, use: string): void => {
    const name = keywordOf(node, bound);
    if (name === null) return;
    const uses = _GXT_KEYWORD_USES[name]!;
    const pairs: any[] = node.hash.pairs;
    if (
      options.development &&
      !options.strictMode &&
      found.keywordWithoutDefinition === null &&
      (name === 'helper' || name === 'modifier') &&
      (use === 'A' || use === 'C') &&
      node.params.length === 0
    ) {
      found.keywordWithoutDefinition = { name, loc: node.loc };
    }
    if (!uses.includes(use)) {
      record(
        1,
        `The \`${name}\` keyword was used incorrectly. It was used as ${_GXT_KEYWORD_USE[use]![0]}, but its valid usages are:\n\n${[
          ...uses,
        ]
          .map((valid) => _GXT_KEYWORD_USE[valid]![1](name))
          .join('\n\n')}\n\nError caused by`,
        node.loc
      );
    } else if (name === 'if' || name === 'unless') {
      ifUnless(name, node, use);
    } else if (name === 'has-block' || name === 'has-block-params') {
      if (pairs.length > 0) {
        record(1, `(${name}) does not take any named arguments`, node.loc);
      } else if (node.params.length > 1) {
        record(1, `(${name}) only takes a single positional argument`, node.loc);
      } else if (node.params.length === 1 && node.params[0].type !== 'StringLiteral') {
        record(1, `(${name}) can only receive a string literal as its first argument`, node.loc);
      }
    } else if (name === 'yield' && pairs.length > 0) {
      const to = pairs.find((pair) => pair.key === 'to');
      if (pairs.length > 1 || to === undefined) {
        record(1, `yield only takes a single named argument: 'to'`, node.hash.loc);
      } else if (to.value.type !== 'StringLiteral') {
        record(1, `you can only yield to a literal string value`, to.value.loc);
      }
    } else if (name === 'each' || name === 'each-in') {
      eachArguments(name, node);
    } else if (name === 'let') {
      letArguments(node);
    } else if (name === 'in-element') {
      inElementArguments(node);
    } else if (name === 'log' && pairs.length > 0) {
      record(1, `(log) does not take any named arguments`, node.loc);
    } else if (name === 'debugger' && (pairs.length > 0 || node.params.length > 0)) {
      record(
        1,
        `debugger does not take any ${node.params.length > 0 ? 'positional' : 'named'} arguments`,
        node.loc
      );
    } else if ((name === 'component' || name === 'helper' || name === 'modifier') && use !== 'M') {
      definitionArguments(name, node);
    }
  };

  if (namedBlocksOf(template.body).length > 0) {
    record(0, `Unexpected named block at the top-level of a template`, template.loc);
  }
  walkTemplateScopes(template, {
    element(node, bound) {
      element(node, bound);
      for (const modifier of node.modifiers) invocation(modifier, bound, 'M');
    },
    block(node, bound) {
      blockBody(node.program, node.path);
      if (node.inverse) blockBody(node.inverse, node.path);
      invocation(node, bound, 'B');
    },
    mustache(node, bound, attr) {
      // An attribute's `{{k}}` without arguments is a value.
      if (attr === undefined) {
        invocation(node, bound, 'A');
      } else if (node.params.length > 0 || node.hash.pairs.length > 0) {
        invocation(node, bound, 'C');
      }
    },
    subexpression(node, bound) {
      invocation(node, bound, 'C');
    },
  });
  return found;
}

/**
 * The syntax error Glimmer raises for `message` at `loc` (a node's source
 * span: `start` and `end` lines, 1-based, and columns) of the template
 * `source` (@glimmer/syntax `generateSyntaxError`): the message, the code at
 * `loc`, and where it is.
 */
export function templateSyntaxError(
  message: string,
  source: string,
  moduleName: string | undefined,
  loc: unknown
): Error {
  const { start, end } = loc as {
    start: { line: number; column: number };
    end: { line: number; column: number };
  };
  const lines = source.split('\n');
  const offset = (position: { line: number; column: number }) =>
    lines.slice(0, position.line - 1).reduce((total, line) => total + line.length + 1, 0) +
    position.column;
  const code = source.slice(offset(start), offset(end));
  const quotedCode = code ? `\n\n|\n|  ${code.split('\n').join('\n|  ')}\n|\n\n` : '';
  const error = new Error(
    `${message}: ${quotedCode}(error occurred in '${moduleName ?? 'an unknown module'}' @ line ${start.line} : column ${start.column})`
  );
  error.name = 'SyntaxError';
  return error;
}
