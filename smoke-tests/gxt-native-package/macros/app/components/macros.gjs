import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { dependencySatisfies, getConfig, getOwnConfig } from '@embroider/macros';
import {
  attempt,
  branch,
  emberSource,
  emberSourceUnlisted,
  ownConfig,
  same,
} from 'gxt-native-fixture-addon';

export default class Macros extends Component {
  @tracked attempt = 'pending';

  constructor(owner, args) {
    super(owner, args);
    attempt().then((result) => {
      this.attempt = result;
    });
  }

  get report() {
    return JSON.stringify({
      // The macros that read configuration, in a file of the app.
      own: getOwnConfig(),
      qunit: getConfig('ember-qunit'),
      unset: getConfig('ember-modifier') ?? null,
      // The same in a v2 addon, and what `dependencySatisfies()` answers
      // there for `ember-source`, its peer.
      addon: ownConfig,
      emberSource,
      branch,
      // And in a file of the app, which lists `ember-source` itself, and in
      // an addon that does not list it.
      appEmberSource: dependencySatisfies('ember-source', '>= 4.0.0'),
      unlisted: emberSourceUnlisted,
      // The CommonJS peer of the addon, which no file of the app imports.
      peer: [same({ list: [1] }, { list: [1] }), same({ list: [1] }, { list: [2] })],
      // p-retry and its CommonJS dependency, which an addon inside the addon
      // imports.
      attempt: this.attempt,
    });
  }

  <template>
    <pre data-test-macros>{{this.report}}</pre>
  </template>
}
