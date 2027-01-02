// `<package>/vite/loose-built-ins.mjs` — Ember's built-in components in a
// loose-mode template that is compiled at build time.
//
// Source of the file of that name in the package that
// scripts/build-gxt-native-package.mjs assembles, where the package's Vite
// preset (`vite/index.mjs`) imports it. ember.js imports it from here for its
// own gxt-native test pages (vite.config.mjs).
//
// A loose-mode template writes `<Input>`, `<Textarea>` and `<LinkTo>` without
// importing them, and Ember finds them by name: every app has a
// `component:input`, a `component:textarea` and a `component:link-to`. The
// gxt-native build registers none of them, so that an app ships only the
// ones it uses. A build gives the template the component instead, as a value
// of its scope (`<LinkTo>` from `@ember/routing`):
//
//   precompileTemplate('<Input @value={{this.name}} />')
//
// becomes
//
//   import { Input as _Input } from '@ember/component';
//   precompileTemplate('<Input @value={{this.name}} />', {
//     scope: () => ({ Input: _Input }),
//   })
//
// before the gxt compiler compiles the call, which then compiles the tag as
// it compiles one of a strict-mode template that imports the component. Only
// a module with such a template gets the import.
//
// The curly forms `{{input …}}`, `{{textarea …}}` and `{{link-to …}}` (also
// as a block, `{{#link-to …}}`) are not part of the build. The gxt compiler
// reads one of the first two as an element named `Input` (or, in a template
// whose scope has `Input`, as the component), and `link-to` is a name that
// nothing is registered under, so a loose-mode template that writes one is
// refused here, with the file and what to write instead.

const TEMPLATE_COMPILATION = '@ember/template-compilation';
const COMPONENT_MODULE = '@ember/component';
const ROUTING_MODULE = '@ember/routing';

// The built-in components: the export, which is also the tag, what the text
// of a template that has the tag holds, and the module that exports it.
const BUILT_INS = [
  ['Input', /<Input[\s/>]/, COMPONENT_MODULE],
  ['Textarea', /<Textarea[\s/>]/, COMPONENT_MODULE],
  ['LinkTo', /<LinkTo[\s/>]/, ROUTING_MODULE],
];
const MODULE_OF = new Map(BUILT_INS.map(([name, , module]) => [name, module]));

// What the text of a template that may have a curly form holds: `{{input`,
// `{{textarea`, `{{link-to` or `{{#link-to`, and then no `.` (a path such as
// `{{input.value}}` reads a block parameter).
const CURLY = /\{\{~?#?\s*(?:input|textarea|link-to)(?![\w.-])/;
const CURLY_FORMS = { input: 'Input', textarea: 'Textarea', 'link-to': 'LinkTo' };
// What to write instead of each.
const TAG_FORMS = {
  input: ['<Input … />', '<Input @value={{this.text}} />'],
  textarea: ['<Textarea … />', '<Textarea @value={{this.text}} />'],
  'link-to': ['<LinkTo …>…</LinkTo>', '<LinkTo @route="about">About</LinkTo>'],
};

/**
 * Whether the module `code` may hold a `precompileTemplate()` call whose
 * template has the tag or the curly form of a built-in component: the
 * modules that `transformLooseBuiltIns` is worth parsing.
 */
export function mayNameBuiltIns(code) {
  return (
    code.includes('precompileTemplate') &&
    (CURLY.test(code) || BUILT_INS.some(([, tag]) => tag.test(code)))
  );
}

// The curly form of a built-in component that the template `text` invokes
// (`input`, `textarea` or `link-to`), or null: a `{{input …}}` in content
// position, or a block `{{#link-to …}}`, whose name is neither a block
// parameter nor one of `bound`, the names of the template's scope. `syntax`
// is `@glimmer/syntax`.
function curlyForm(syntax, text, bound) {
  const blockParams = [];
  const scoped = {
    enter(node) {
      blockParams.push(node.blockParams);
    },
    exit() {
      blockParams.pop();
    },
  };
  let found = null;
  const invoked = (node) => {
    const name = node.path.type === 'PathExpression' ? node.path.original : null;
    if (found !== null || !Object.hasOwn(CURLY_FORMS, name)) return;
    if (bound.has(name) || blockParams.some((names) => names.includes(name))) return;
    found = name;
  };
  syntax.traverse(syntax.preprocess(text), {
    Block: scoped,
    ElementNode: scoped,
    BlockStatement: invoked,
    MustacheStatement(node, path) {
      const parent = path.parent?.node.type;
      if (parent === 'AttrNode' || parent === 'ConcatStatement') return;
      invoked(node);
    },
  });
  return found;
}

// The message for a loose-mode template that invokes the curly form `name`.
function curlyFormMessage(name) {
  const tag = CURLY_FORMS[name];
  const [form, example] = TAG_FORMS[name];
  return (
    'the template writes `{{' +
    name +
    ' …}}`, the curly form of `<' +
    tag +
    '>`, which the gxt-native build does not have. Write `' +
    form +
    '`, with its arguments as `@`-arguments (`' +
    example +
    '`).'
  );
}

// Whether `call` calls the `precompileTemplate` that the module imports from
// `@ember/template-compilation`.
function isPrecompileTemplate(call) {
  const callee = call.get('callee');
  if (!callee.isIdentifier()) return false;
  const binding = call.scope.getBinding(callee.node.name);
  if (binding === undefined || binding.kind !== 'module') return false;
  const specifier = binding.path;
  if (!specifier.isImportSpecifier()) return false;
  const imported = specifier.node.imported;
  return (
    (imported.name ?? imported.value) === 'precompileTemplate' &&
    specifier.parentPath.node.source.value === TEMPLATE_COMPILATION
  );
}

// The text of a template that is written out in the call, or null.
function templateText(node) {
  if (node === undefined) return null;
  if (node.type === 'StringLiteral') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    const text = node.quasis[0].value.cooked;
    return typeof text === 'string' ? text : null;
  }
  return null;
}

const keyOf = (property) =>
  property.computed
    ? null
    : property.key.type === 'Identifier'
      ? property.key.name
      : property.key.type === 'StringLiteral'
        ? property.key.value
        : null;

// The object that the `scope` option returns: of `() => ({ … })`, of a
// function or of a method whose body is `return { … };`. null for any other
// form, which the gxt compiler does not compile at build time either.
function scopeObject(property) {
  const fn = property.type === 'ObjectMethod' ? property : property.value;
  if (
    fn.type !== 'ArrowFunctionExpression' &&
    fn.type !== 'FunctionExpression' &&
    fn.type !== 'ObjectMethod'
  ) {
    return null;
  }
  let body = fn.body;
  if (body.type === 'BlockStatement') {
    if (body.body.length !== 1 || body.body[0].type !== 'ReturnStatement') return null;
    body = body.body[0].argument;
  }
  return body !== null && body.type === 'ObjectExpression' ? body : null;
}

/**
 * Babel plugin: a loose-mode `precompileTemplate()` call whose template has
 * the tag of a built-in component gets the component in its `scope`, and the
 * module imports it from the module that exports it (`@ember/component`,
 * `@ember/routing`). A strict-mode call, a call whose
 * template or options are not written out in it, and a scope that has the
 * name already stay as they are. A loose-mode call whose template invokes
 * the curly form of a built-in component fails the build.
 *
 * Its option `syntax` is a function that returns `@glimmer/syntax`, called
 * for a template that may have a curly form.
 */
export function looseBuiltIns({ types: t }) {
  return {
    name: 'ember-gxt-native:loose-built-ins',
    visitor: {
      Program: {
        enter(_program, state) {
          // export name → the identifier the module imports it as
          state.builtIns = new Map();
        },
        exit(program, state) {
          if (state.builtIns.size === 0) return;
          const specifiers = new Map();
          for (const [name, local] of state.builtIns) {
            const module = MODULE_OF.get(name);
            if (!specifiers.has(module)) specifiers.set(module, []);
            specifiers.get(module).push(t.importSpecifier(t.cloneNode(local), t.identifier(name)));
          }
          program.unshiftContainer(
            'body',
            [...specifiers].map(([module, imported]) =>
              t.importDeclaration(imported, t.stringLiteral(module))
            )
          );
          state.file.metadata.looseBuiltIns = [...state.builtIns.keys()];
        },
      },
      CallExpression(call, state) {
        if (!isPrecompileTemplate(call)) return;
        const [template, options] = call.node.arguments;
        const text = templateText(template);
        if (text === null) return;
        let scope = null;
        if (options !== undefined) {
          if (options.type !== 'ObjectExpression') return;
          for (const property of options.properties) {
            if (property.type === 'SpreadElement') return;
            const key = keyOf(property);
            if (key === null) return;
            if (key === 'strictMode') {
              if (property.type !== 'ObjectProperty' || property.value.type !== 'BooleanLiteral') {
                return;
              }
              if (property.value.value) return;
            } else if (key === 'scope') {
              scope = scopeObject(property);
              if (scope === null) return;
            }
          }
        }
        const bound = new Set(
          scope === null
            ? []
            : scope.properties.map((property) =>
                property.type === 'SpreadElement' ? null : keyOf(property)
              )
        );
        if (CURLY.test(text)) {
          const curly = curlyForm(state.opts.syntax(), text, bound);
          if (curly !== null) throw call.buildCodeFrameError(curlyFormMessage(curly));
        }
        const names = BUILT_INS.filter(([name, tag]) => tag.test(text) && !bound.has(name)).map(
          ([name]) => name
        );
        if (names.length === 0) return;
        const values = names.map((name) => {
          let local = state.builtIns.get(name);
          if (local === undefined) {
            local = call.scope.getProgramParent().generateUidIdentifier(name);
            state.builtIns.set(name, local);
          }
          return t.objectProperty(t.identifier(name), t.cloneNode(local));
        });
        if (scope !== null) {
          scope.properties.push(...values);
          return;
        }
        const property = t.objectProperty(
          t.identifier('scope'),
          t.arrowFunctionExpression([], t.objectExpression(values))
        );
        if (options === undefined) call.node.arguments.push(t.objectExpression([property]));
        else options.properties.push(property);
      },
    },
  };
}

/**
 * Give the loose-mode templates of the module `code` (the file `file`, a .js
 * or .ts file) the built-in components they name, and refuse one that
 * invokes a curly form. Returns `{ code, map }`, or null for a module that
 * has no template to change. `babel` is `@babel/core`; `syntax` is a
 * function that returns `@glimmer/syntax`.
 */
export function transformLooseBuiltIns(babel, code, file, syntax) {
  const result = babel.transformSync(code, {
    filename: file,
    configFile: false,
    babelrc: false,
    browserslistConfigFile: false,
    parserOpts: {
      plugins: ['decorators-legacy', ...(/\.[cm]?ts$/.test(file) ? ['typescript'] : [])],
    },
    plugins: [[looseBuiltIns, { syntax }]],
    sourceMaps: true,
  });
  if (result.metadata.looseBuiltIns === undefined) return null;
  return { code: result.code, map: result.map };
}
