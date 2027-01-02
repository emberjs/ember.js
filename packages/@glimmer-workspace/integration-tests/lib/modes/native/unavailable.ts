import { RenderTest } from '../../render-test';
import { JitRenderDelegate } from './delegate';

/**
 * The gxt-native build's stand-ins for the harness modules that render through the Glimmer VM's
 * server and rehydration builders (`../node/env`, `../rehydration/delegate`,
 * `../rehydration/partial-rehydration-delegate`, `../rehydration/gxt-delegate`,
 * `../../suites/custom-dom-helper`). The build has neither render mode: it renders to a browser
 * DOM, from scratch.
 *
 * Each delegate names the reason in `unavailable`, and `suite()` registers no test for it.
 */
const NO_SERVER_RENDER =
  'the gxt-native build has no server render mode (no SimpleDOM document, no serializing builder)';
const NO_REHYDRATION =
  'the gxt-native build has no rehydration (no rehydrating builder; it renders from scratch)';

export class NodeJitRenderDelegate extends JitRenderDelegate {
  static override style = 'node jit';
  static readonly unavailable: string = NO_SERVER_RENDER;
}

export class JitSerializationDelegate extends NodeJitRenderDelegate {
  static override style = 'jit serialization';
}

export class InteractiveNodeJitRenderDelegate extends NodeJitRenderDelegate {
  static override style = 'interactive node jit';
}

export class InteractiveJitSerializationDelegate extends JitSerializationDelegate {
  static override style = 'interactive jit serialization';
}

/** The base class of the server-side suites, which the suite modules extend when they load. */
export class AbstractNodeTest extends RenderTest {}

export class RehydrationDelegate extends JitRenderDelegate {
  static override style = 'rehydration';
  static readonly unavailable: string = NO_REHYDRATION;
}

export class PartialRehydrationDelegate extends RehydrationDelegate {}

export class GxtRehydrationDelegate extends RehydrationDelegate {}

export function gxtUnsupportedReason(_suiteName: string, _testName: string): string | undefined {
  return undefined;
}
