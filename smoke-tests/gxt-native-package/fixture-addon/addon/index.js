import { dependencySatisfies, getOwnConfig, macroCondition } from '@embroider/macros';
import equal from 'fast-deep-equal';

// What the app set for this addon (`setConfig` of `buildMacros()`).
export const ownConfig = getOwnConfig();

// What `dependencySatisfies('ember-source', …)` answers in an addon that has
// `ember-source` as a peer, for ranges as addons write them.
export const emberSource = {
  '*': dependencySatisfies('ember-source', '*'),
  '>= 4.0.0': dependencySatisfies('ember-source', '>= 4.0.0'),
  '>=3.28.0 <5.0.0': dependencySatisfies('ember-source', '>=3.28.0 <5.0.0'),
  '^6.8.0-beta.1 || >= 6.8.0': dependencySatisfies('ember-source', '^6.8.0-beta.1 || >= 6.8.0'),
  '>= 7.0.0-alpha.1': dependencySatisfies('ember-source', '>= 7.0.0-alpha.1'),
  '>= 7.7.0-alpha.1': dependencySatisfies('ember-source', '>= 7.7.0-alpha.1'),
  '>= 7.7.0': dependencySatisfies('ember-source', '>= 7.7.0'),
  '^7.7.0': dependencySatisfies('ember-source', '^7.7.0'),
  '>= 7.8.0-alpha.1': dependencySatisfies('ember-source', '>= 7.8.0-alpha.1'),
  '>= 8.0.0-beta.1': dependencySatisfies('ember-source', '>= 8.0.0-beta.1'),
  '>= 99.0.0': dependencySatisfies('ember-source', '>= 99.0.0'),
};

// The build keeps one branch.
export const branch = macroCondition(dependencySatisfies('ember-source', '>= 4.0.0'))
  ? 'ember 4 or newer'
  : 'older than ember 4';

// fast-deep-equal is a CommonJS package and a peer of this addon: the app
// installs it.
export function same(a, b) {
  return equal(a, b);
}

// What the addon in this package's own node_modules exports.
export { attempt, emberSourceUnlisted } from 'gxt-native-fixture-inner-addon';
