'use strict';

// The classic-dist guard of scripts/bundle-size-check.mjs: the live gxt-bridge
// calls of a dist file, read from its AST (scripts/dist-ast.mjs
// `liveGxtBridgeCalls`), where the gxt-bridge functions are those gxt-bridge.ts
// exports (`gxtBridgeFunctions`).

QUnit.module('the functions gxt-bridge.ts exports', function (hooks) {
  let gxtBridgeFunctions;

  hooks.before(async function () {
    ({ gxtBridgeFunctions } = await import('../../scripts/dist-ast.mjs'));
  });

  QUnit.test('are read from gxt-bridge.ts', function (assert) {
    let names = gxtBridgeFunctions();

    for (let name of [
      'getGxtRenderer',
      'installCompilePipelinePart',
      'setClassicRouteWrapper',
      'getRouteOutletHooks',
    ]) {
      assert.true(names.has(name), `${name} is a gxt-bridge function`);
    }
    assert.false(names.has('GXT_ARGS_SYMBOL'), 'a constant is none');
    assert.false(names.has('GxtRenderer'), 'a type is none');
  });

  QUnit.test('are the functions its exports declare', function (assert) {
    let source = [
      'export function getGxtRenderer(): object | null { return null; }',
      'export const installPart = (part: object): void => {};',
      'export const reset = function (): void {};',
      'function setHost(host: object): void {}',
      'export { setHost };',
      'export const KEYS: readonly string[] = [];',
      'export interface Host { name: string }',
      'export type Name = string;',
      'export function overloaded(a: string): void;',
      'export function overloaded(a: unknown): void {}',
    ].join('\n');

    assert.deepEqual([...gxtBridgeFunctions(source, 'bridge.ts')].sort(), [
      'getGxtRenderer',
      'installPart',
      'overloaded',
      'reset',
      'setHost',
    ]);
  });

  QUnit.test('throw for a file that is not the bridge', function (assert) {
    assert.throws(
      () => gxtBridgeFunctions('export function render(): void {}', 'other.ts'),
      /other\.ts exports no function getGxtRenderer/
    );
  });
});

QUnit.module('the live gxt-bridge calls of a classic dist file', function (hooks) {
  let liveGxtBridgeCalls;

  hooks.before(async function () {
    ({ liveGxtBridgeCalls } = await import('../../scripts/dist-ast.mjs'));
  });

  QUnit.test('a file that only names the bridge has none', function (assert) {
    let code = [
      '/**',
      ' * In GXT builds the renderer reads `getGxtRenderer()?.compilePipeline`, and',
      ' * compile.ts calls `installCompilePipelinePart(…)`.',
      ' */',
      'function getGxtRenderer() {',
      '  return null;',
      '}',
      'function getGxtGlimmerHost() {',
      '  return null;',
      '}',
      'export { getGxtRenderer, getGxtGlimmerHost };',
    ].join('\n');

    assert.deepEqual(liveGxtBridgeCalls(code, 'clean.js'), []);
  });

  QUnit.test('a commented-out call is none', function (assert) {
    let code = [
      '// installRenderPassPart({ render });',
      '/* setGxtRenderer(renderer); */',
      'export function render() {',
      '  // getGxtRenderer()?.compilePipeline.cellFor(obj, key);',
      '  return null;',
      '}',
    ].join('\n');

    assert.deepEqual(liveGxtBridgeCalls(code, 'commented-out.js'), []);
  });

  QUnit.test('a string that reads like a call is none', function (assert) {
    let code = "export const message = 'installRenderPassPart( runs in GXT builds only';";

    assert.deepEqual(liveGxtBridgeCalls(code, 'string.js'), []);
  });

  QUnit.test('a call after a string that opens a block comment is found', function (assert) {
    let code = [
      'const open = "/*";',
      'installCompilePipelinePart({ cellFor });',
      'const close = "*/";',
      'export { open, close };',
    ].join('\n');

    assert.deepEqual(liveGxtBridgeCalls(code, 'hidden-block.js'), ['installCompilePipelinePart()']);
  });

  QUnit.test('a read after a string that opens a line comment is found', function (assert) {
    let code = [
      'export function cell(obj, key) {',
      '  const path = "a//b"; return getGxtRenderer()?.compilePipeline.cellFor(obj, key);',
      '}',
    ].join('\n');

    assert.deepEqual(liveGxtBridgeCalls(code, 'hidden-line.js'), ['getGxtRenderer()']);
  });

  QUnit.test('a call through a member or an optional call is found', function (assert) {
    let code = [
      'bridge.setGxtRenderer(renderer);',
      'installRenderPassPart?.({ render });',
      'const host = getGxtGlimmerHost();',
    ].join('\n');

    assert.deepEqual(liveGxtBridgeCalls(code, 'calls.js'), [
      'setGxtRenderer()',
      'installRenderPassPart()',
      'getGxtGlimmerHost()',
    ]);
  });

  QUnit.test('a call of the classic route hooks is found', function (assert) {
    let code = [
      'setClassicRouteWrapper(CLASSIC_OUTLET);',
      'export function renderRoute(route) {',
      '  getRouteOutletHooks()?.renderRoute(route);',
      '}',
    ].join('\n');

    assert.deepEqual(liveGxtBridgeCalls(code, 'routing.js'), [
      'setClassicRouteWrapper()',
      'getRouteOutletHooks()',
    ]);
  });
});
