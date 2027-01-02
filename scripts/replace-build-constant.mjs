import { createRequire } from 'node:module';

const babel = createRequire(import.meta.url)('@babel/core');

/**
 * Inline a build-time constant (`__GXT_MODE__`, `__GXT_CLASSIC_COMPONENTS__`)
 * into first-party source, for both rollup.config.mjs and vite.config.mjs.
 *
 * Every reference to the identifier `name` becomes the literal
 * `String(valueFor(id))`. The references are read from the module's AST, so
 * text that only spells the name is left as it is: a string, the text of a
 * template literal, a regular expression, a comment. So is every other use of
 * the identifier: a member name (`globalThis.name`), an object key, a
 * declaration (`const name`, `declare const name`) and an assignment target
 * (`name = …`), so a write can never become `globalThis.true = true`. A
 * shorthand property `{ name }` becomes `{ name: value }`. Vite's `define`
 * cannot do this job: it runs through esbuild's source transform, which the
 * vite configs disable.
 *
 * An HTML page (`vite build` transforms index.html itself) gets the constant
 * in its inline scripts only; the inline module scripts the Vite dev server
 * serves as `?html-proxy` modules are modules. A module or inline script that
 * contains the name but cannot be parsed (as JavaScript or TypeScript, with
 * decorators) fails the build.
 *
 * @param {string} name the identifier to replace
 * @param {(id: string) => unknown} valueFor the literal for a module id
 * @param {'pre' | 'post'} [enforce] vite plugin ordering
 */
export function replaceBuildConstant(name, valueFor, enforce) {
  return {
    name: `replace-build-constant:${name}`,
    ...(enforce ? { enforce } : {}),
    transform(code, id) {
      const cleanId = id.split('?')[0].split('#')[0];
      if (cleanId.includes('/node_modules/')) return null;
      if (!code.includes(name)) return null;
      const value = String(valueFor(cleanId));
      const replaced =
        cleanId.endsWith('.html') && !/[?&]html-proxy\b/.test(id)
          ? inlineInScripts(code, cleanId, name, value)
          : inlineConstant(code, cleanId, name, value);
      if (replaced === code) return null;
      return { code: replaced, map: null };
    },
  };
}

/**
 * An HTML page with the constant inlined in each inline `<script>`; the rest
 * of the page is kept. Exported for tests.
 */
export function inlineInScripts(html, filename, name, value) {
  let index = 0;
  return html.replace(/(<script\b[^>]*>)([\s\S]*?)(<\/script>)/gi, (_, open, body, close) => {
    const script = `${filename} (inline script ${index++})`;
    return open + (body.includes(name) ? inlineConstant(body, script, name, value) : body) + close;
  });
}

/**
 * `code` with each reference to the identifier `name` replaced by `value`.
 * Exported for tests.
 */
export function inlineConstant(code, filename, name, value) {
  let ast;
  try {
    ast = babel.parseSync(code, {
      filename,
      configFile: false,
      babelrc: false,
      sourceType: 'module',
      parserOpts: {
        plugins: ['typescript', ['decorators', { decoratorsBeforeExport: true }]],
      },
    });
  } catch (error) {
    throw new Error(`replace-build-constant: cannot parse ${filename} to inline ${name}`, {
      cause: error,
    });
  }
  const edits = [];
  babel.traverse(ast, {
    Identifier(path) {
      const { node, parent } = path;
      if (node.name !== name || !path.isReferencedIdentifier()) return;
      if (
        (parent.type === 'AssignmentExpression' && parent.left === node) ||
        parent.type === 'UpdateExpression'
      ) {
        return;
      }
      const shorthand = parent.type === 'ObjectProperty' && parent.shorthand;
      edits.push([node.start, node.end, shorthand ? `${name}: ${value}` : value]);
    },
  });
  let out = code;
  for (const [start, end, text] of edits.sort((a, b) => b[0] - a[0])) {
    out = out.slice(0, start) + text + out.slice(end);
  }
  return out;
}
