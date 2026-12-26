import { assert } from '@ember/debug';
import { DEBUG } from '@glimmer/env';
import type * as AST from '@glimmer/syntax/lib/v1/api';
import type { ASTPlugin } from '@glimmer/syntax/lib/parser/tokenizer-event-handlers';
import print from '@glimmer/syntax/lib/generation/print';
import calculateLocationDisplay from '../system/calculate-location-display';
import type { EmberASTPluginEnvironment } from '../types';
import { isPath, isStringLiteral, trackLocals } from './utils';

/**
 @module ember
*/

/**
  A Glimmer2 AST transformation that replaces all instances of

  ```handlebars
  {{helper "..." ...}}
  ```

  with

  ```handlebars
  {{helper (-resolve "helper:...") ...}}
  ```

  and

  ```handlebars
  {{helper ... ...}}
  ```

  with

  ```handlebars
  {{helper (-disallow-dynamic-resolution ...) ...}}
  ```

  and

  ```handlebars
  {{modifier "..." ...}}
  ```

  with

  ```handlebars
  {{modifier (-resolve "modifier:...") ...}}
  ```
  and

  ```handlebars
  {{modifier ... ...}}
  ```

  with

  ```handlebars
  {{modifier (-disallow-dynamic-resolution ...) ...}}
  ```

  @private
  @class TransformResolutions
*/

const TARGETS = Object.freeze(['helper', 'modifier']);

export default function transformResolutions(env: EmberASTPluginEnvironment): ASTPlugin {
  let { builders: b } = env.syntax;
  let moduleName = env.meta?.moduleName;
  let { hasLocal, node: tracker, visitor } = trackLocals(env);
  let seen: Set<AST.Node> | undefined;

  return {
    name: 'transform-resolutions',

    visitor: {
      ...visitor,

      Template: {
        enter(node: AST.Template) {
          seen = new Set();
          tracker.enter(node);
        },

        exit(node: AST.Template) {
          tracker.exit(node);
          seen = undefined;
        },
      },

      MustacheStatement(node: AST.MustacheStatement): AST.Node | void {
        assert('[BUG] seen set should be available', seen);

        if (seen.has(node)) {
          return;
        }

        if (
          isPath(node.path) &&
          !isLocalVariable(node.path, hasLocal) &&
          TARGETS.indexOf(node.path.original) !== -1
        ) {
          let result = b.mustache(
            node.path,
            transformParams(b, node.params, node.path.original, moduleName, node.loc),
            node.hash,
            node.trusting,
            node.loc,
            node.strip
          );

          // Avoid double/infinite-processing
          seen.add(result);

          return result;
        }
      },
      SubExpression(node: AST.SubExpression): AST.Node | void {
        assert('[BUG] seen set should be available', seen);

        if (seen.has(node)) {
          return;
        }

        if (
          isPath(node.path) &&
          !isLocalVariable(node.path, hasLocal) &&
          TARGETS.indexOf(node.path.original) !== -1
        ) {
          let result = b.sexpr(
            node.path,
            transformParams(b, node.params, node.path.original, moduleName, node.loc),
            node.hash,
            node.loc
          );

          // Avoid double/infinite-processing
          seen.add(result);

          return result;
        }
      },
    },
  };
}

function isLocalVariable(node: AST.PathExpression, hasLocal: (k: string) => boolean): boolean {
  return node.head.type === 'VarHead' && node.tail.length === 0 && hasLocal(node.head.name);
}

function transformParams(
  b: EmberASTPluginEnvironment['syntax']['builders'],
  params: AST.Expression[],
  type: string,
  moduleName: string | undefined,
  loc: AST.SourceLocation | undefined
): AST.Expression[] {
  let [first, ...rest] = params;

  assert(
    `The ${type} keyword requires at least one positional arguments ${calculateLocationDisplay(
      moduleName,
      loc
    )}`,
    first
  );

  // Production builds strip the assertion; leave the call alone so that the keyword's own
  // validation reports the error.
  if (!first) {
    return params;
  }

  if (isStringLiteral(first)) {
    return [
      b.sexpr(
        b.path('-resolve', first.loc),
        [b.string(`${type}:${first.value}`)],
        undefined,
        first.loc
      ),
      ...rest,
    ];
  } else if (DEBUG) {
    return [
      b.sexpr(
        b.path('-disallow-dynamic-resolution', first.loc),
        [first],
        b.hash([
          b.pair('type', b.string(type), first.loc),
          b.pair('loc', b.string(calculateLocationDisplay(moduleName, loc)), first.loc),
          b.pair('original', b.string(print(first))),
        ]),
        first.loc
      ),
      ...rest,
    ];
  } else {
    return params;
  }
}
