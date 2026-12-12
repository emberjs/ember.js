// scripts/dist-ast.mjs — reads the code of a shipped dist file with babel, so
// the dist gates (assert-native-dist.mjs, bundle-size-check.mjs) read imports
// and calls from the AST and never from text: a comment, a string or a regex
// literal that looks like an import or a call is none.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const babel = createRequire(import.meta.url)('@babel/core');

// The name a call is made through: `name(…)`, `obj.name(…)`, `obj["name"](…)`
// and `(0, name)(…)`; `null` for any other callee.
function calleeName(callee) {
  if (callee.type === 'SequenceExpression') {
    return calleeName(callee.expressions[callee.expressions.length - 1]);
  }
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type === 'MemberExpression' || callee.type === 'OptionalMemberExpression') {
    if (!callee.computed && callee.property.type === 'Identifier') return callee.property.name;
    if (callee.computed && callee.property.type === 'StringLiteral') return callee.property.value;
  }
  return null;
}

// Parse one shipped file: its static / dynamic import specifiers (from the AST,
// so doc-comment examples never count), the names its calls are made through
// (`calleeName`), and its code re-printed WITHOUT comments. Rollup's residue of
// `__GXT_MODE__`-folded guards — `if (false && …) ;`, a dead statement a
// minifier deletes — is removed from the grep text too.
export function analyze(code, filename) {
  const result = babel.transformSync(code, {
    filename,
    configFile: false,
    babelrc: false,
    sourceType: 'module',
    comments: false,
    ast: true,
    code: true,
  });
  const statics = new Set();
  const dynamics = new Set();
  const calls = [];
  for (const node of result.ast.program.body) {
    if (
      (node.type === 'ImportDeclaration' ||
        node.type === 'ExportNamedDeclaration' ||
        node.type === 'ExportAllDeclaration') &&
      node.source
    ) {
      statics.add(node.source.value);
    }
  }
  babel.traverse(result.ast, {
    'CallExpression|OptionalCallExpression'(path) {
      const { node } = path;
      const arg = node.arguments[0];
      if (node.callee.type === 'Import' && arg?.type === 'StringLiteral') {
        dynamics.add(arg.value);
        return;
      }
      const callee = calleeName(node.callee);
      if (callee !== null) calls.push(callee);
    },
    ImportExpression(path) {
      if (path.node.source.type === 'StringLiteral') dynamics.add(path.node.source.value);
    },
  });
  const text = result.code.replace(/if \(false && [^;{}]*\);?/g, '');
  return { statics: [...statics], dynamics: [...dynamics], calls, text };
}

// The functions gxt-bridge.ts exports, read from its source: the declarations
// of `export function f`, `export const f = () => …` / `function …` and
// `export { f }`. A function is listed by its declared name, the name a bundle
// calls it by.
const GXT_BRIDGE_SOURCE = fileURLToPath(
  new URL('../packages/@ember/-internals/gxt-backend/gxt-bridge.ts', import.meta.url)
);

export function gxtBridgeFunctions(
  source = readFileSync(GXT_BRIDGE_SOURCE, 'utf-8'),
  filename = GXT_BRIDGE_SOURCE
) {
  const { program } = babel.parseSync(source, {
    filename,
    configFile: false,
    babelrc: false,
    parserOpts: { plugins: ['typescript'] },
  });
  const functions = (declaration) => {
    if (declaration?.type === 'FunctionDeclaration') return [declaration.id.name];
    if (declaration?.type !== 'VariableDeclaration') return [];
    return declaration.declarations
      .filter(
        (d) =>
          d.id.type === 'Identifier' &&
          (d.init?.type === 'ArrowFunctionExpression' || d.init?.type === 'FunctionExpression')
      )
      .map((d) => d.id.name);
  };
  const declared = new Set(
    program.body.flatMap((node) =>
      functions(node.type === 'ExportNamedDeclaration' ? node.declaration : node)
    )
  );
  const names = new Set();
  for (const node of program.body) {
    if (node.type !== 'ExportNamedDeclaration' || node.source) continue;
    for (const name of functions(node.declaration)) names.add(name);
    for (const { local } of node.specifiers) {
      if (declared.has(local.name)) names.add(local.name);
    }
  }
  if (!names.has('getGxtRenderer')) {
    throw new Error(`${filename} exports no function getGxtRenderer: is it gxt-bridge.ts?`);
  }
  return names;
}

// The calls of gxt-bridge functions the classic dist must not contain (see
// bundle-size-check.mjs). Shared Ember code calls them only in `if
// (__GXT_MODE__)` branches, or in functions only such branches call, and the
// classic build deletes those, so any call of one is live gxt-bridge code. A
// dead `function getGxtRenderer() {…}` stub and a doc-comment that names the
// bridge are no call.
let bridgeFunctions;

/**
 * The live gxt-bridge calls of one dist file, as `name()`, each name once, in
 * order.
 */
export function liveGxtBridgeCalls(code, filename) {
  bridgeFunctions ??= gxtBridgeFunctions();
  const found = new Set();
  for (const callee of analyze(code, filename).calls) {
    if (bridgeFunctions.has(callee)) found.add(`${callee}()`);
  }
  return [...found];
}
