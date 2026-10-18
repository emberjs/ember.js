// The syntax checks of the compat build's templates that compile at build
// time.
//
// The compat runtime compile rejects the uses of a keyword and of a named
// block that Glimmer rejects (gxt-backend/template-syntax.ts, run by
// ast-transforms.ts `gxtKeywordAssert`). A template the gxt compiler plugin
// compiles at build time (a `<template>` of a `.gjs` / `.gts` module, the
// static string of a `precompileTemplate(…)` call of one of Ember's own
// modules) never reaches the runtime compile, and the plugin takes no AST
// visitor. `checkBuildTimeTemplates` runs the same checks on those templates
// before the plugin compiles their module, and throws the same syntax error:
// the build fails, as an Ember build fails on Glimmer's, and the built code
// has none of the check.
//
// A keyword is the name only while nothing binds it. A `<template>` reads the
// JavaScript scope it is written in, so every name its module binds counts as
// bound (more than the names in scope where the template is: a keyword that
// any binding of the module shadows is not reported). A `precompileTemplate`
// call has the names of its `scope`.

import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const localRequire = createRequire(import.meta.url);
const SYNTAX_SOURCE = fileURLToPath(
  new URL('../packages/@ember/-internals/gxt-backend/template-syntax.ts', import.meta.url)
);
const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));

let templateSyntax = null;

// template-syntax.ts imports nothing: its types are stripped, and the module
// is loaded as it is.
function loadTemplateSyntax() {
  if (templateSyntax === null) {
    const ts = localRequire('typescript');
    const { outputText } = ts.transpileModule(readFileSync(SYNTAX_SOURCE, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    templateSyntax = import(
      `data:text/javascript;base64,${Buffer.from(outputText, 'utf8').toString('base64')}`
    );
  }
  return templateSyntax;
}

const GXT_COMPILER_FILE = fileURLToPath(
  new URL('../node_modules/@lifeart/gxt/dist/gxt.compiler.es.js', import.meta.url)
);

/**
 * What the checks read a module with, loaded as the gxt compiler loads them
 * (its own dependencies): `@glimmer/syntax`, `content-tag` and `@babel/core`.
 * `gxtCompilerFile` is the file of `@lifeart/gxt/compiler`.
 */
export function buildTimeTemplateTools(gxtCompilerFile = GXT_COMPILER_FILE) {
  // The real file: the package's dependencies are next to it, not next to a
  // link to it.
  const gxtRequire = createRequire(realpathSync(gxtCompilerFile));
  let preprocessor = null;
  return {
    preprocess: (source) => gxtRequire('@glimmer/syntax').preprocess(source),
    contentTag: () => (preprocessor ??= new (gxtRequire('content-tag').Preprocessor)()),
    babel: () => gxtRequire('@babel/core'),
  };
}

function parseModule(tools, code, file) {
  return tools.babel().parseSync(code, {
    filename: file,
    configFile: false,
    babelrc: false,
    sourceType: 'module',
    parserOpts: {
      plugins: [
        ['typescript', {}],
        ['decorators', { decoratorsBeforeExport: true }],
      ],
    },
  });
}

// Every name a module binds, in any of its scopes.
function boundNames(tools, ast) {
  const names = new Set();
  tools.babel().traverse(ast, {
    Scopable(path) {
      for (const name of Object.keys(path.scope.bindings)) names.add(name);
    },
  });
  return names;
}

// The static value of a `precompileTemplate` argument, or `undefined`.
function staticString(node) {
  if (node?.type === 'StringLiteral') return node.value;
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0].value.cooked;
  }
  return undefined;
}

// The templates of the `precompileTemplate(…)` calls of a module that have a
// static template string, as the gxt compiler plugin compiles them: the
// string, whether it is a strict-mode template, and the names of its scope.
function precompiledTemplates(tools, code, file) {
  const ast = parseModule(tools, code, file);
  const found = [];
  tools.babel().traverse(ast, {
    CallExpression(path) {
      const callee = path.node.callee;
      if (callee.type !== 'Identifier') return;
      const binding = path.scope.getBinding(callee.name);
      if (
        binding?.path.type !== 'ImportSpecifier' ||
        binding.path.parent.source.value !== '@ember/template-compilation' ||
        (binding.path.node.imported.name ?? binding.path.node.imported.value) !==
          'precompileTemplate'
      ) {
        return;
      }
      const [templateNode, optionsNode] = path.node.arguments;
      const source = staticString(templateNode);
      if (source === undefined) return;
      let strictMode = false;
      let moduleName;
      const scopeNames = new Set();
      if (optionsNode?.type === 'ObjectExpression') {
        for (const property of optionsNode.properties) {
          if (property.type !== 'ObjectProperty' && property.type !== 'ObjectMethod') continue;
          const key = property.key.name ?? property.key.value;
          if (key === 'strictMode' && property.value?.type === 'BooleanLiteral') {
            strictMode = property.value.value;
          } else if (key === 'moduleName') {
            moduleName = staticString(property.value);
          } else if (key === 'scope') {
            // `scope: () => ({ a, b })`, or a function that returns the object.
            const value = property.type === 'ObjectMethod' ? property : property.value;
            let object = value.body;
            if (object?.type === 'BlockStatement') {
              object = object.body.find(
                (statement) => statement.type === 'ReturnStatement'
              )?.argument;
            }
            for (const entry of object?.type === 'ObjectExpression' ? object.properties : []) {
              const name = entry.key?.name ?? entry.key?.value;
              if (typeof name === 'string') scopeNames.add(name);
            }
          }
        }
      }
      found.push({ source, strictMode, scopeNames, moduleName });
    },
  });
  return found;
}

/**
 * Throws the syntax error of the first template of the module `code` (the file
 * `id`) that uses a keyword or a named block where the template language has
 * none. The templates are those the gxt compiler plugin compiles at build
 * time: the `<template>`s of a `.gjs` / `.gts` module and, with
 * `precompileTemplate`, the static strings of the module's
 * `precompileTemplate(…)` calls. `tools` is `buildTimeTemplateTools(…)`.
 */
export async function checkBuildTimeTemplates(code, id, tools, options = {}) {
  const file = id.split('?')[0];
  const isTemplateTag = /\.g[jt]s$/.test(file);
  if (!isTemplateTag && !options.precompileTemplate) return;
  const { templateSyntaxFindings, templateSyntaxError } = await loadTemplateSyntax();
  const moduleName = relative(PROJECT_ROOT, file);

  // The error of `source`, if it has one with the names `scopeNames()` bound.
  // The names are read only for a template that has an error without them.
  const check = (source, strictMode, scopeNames, name) => {
    const template = tools.preprocess(source);
    const find = (names) =>
      templateSyntaxFindings(template, { scopeNames: names, strictMode, development: false })
        .syntaxError;
    if (find(null) === null) return;
    const found = find(scopeNames());
    if (found === null) return;
    const error = templateSyntaxError(found.message, source, name, found.loc);
    // The error is about the template: where the check ran says nothing.
    error.stack = `${error.name}: ${error.message}`;
    throw error;
  };

  // The module as JavaScript: a `.gjs` / `.gts` module with its `<template>`s
  // lowered.
  let script = null;
  const moduleScript = () =>
    (script ??= isTemplateTag ? tools.contentTag().process(code, { filename: file }).code : code);

  if (isTemplateTag) {
    let names = null;
    const moduleNames = () =>
      (names ??= boundNames(tools, parseModule(tools, moduleScript(), file)));
    for (const template of tools.contentTag().parse(code, { filename: file })) {
      check(template.contents, true, moduleNames, moduleName);
    }
  }
  if (options.precompileTemplate) {
    for (const template of precompiledTemplates(tools, moduleScript(), file)) {
      check(
        template.source,
        template.strictMode,
        () => template.scopeNames,
        template.moduleName ?? moduleName
      );
    }
  }
}
