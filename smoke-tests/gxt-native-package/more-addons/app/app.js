import Application from 'ember-strict-application-resolver';
import AbilitiesService from 'ember-can/services/abilities';
import FlashMessagesService from 'ember-cli-flash/services/flash-messages';
import IntlService from 'ember-intl/services/intl';
import KeyboardService from 'ember-keyboard/services/keyboard';
import SortableStateService from 'ember-sortable/services/ember-sortable-internal-state';
// The style sheets of ember-power-select and of the dropdown it opens.
import 'ember-basic-dropdown/styles';
import 'ember-power-select/styles';

export default class App extends Application {
  // ember-can looks an ability up as `ability:post`: app/abilities/post.js.
  plurals = { ability: 'abilities' };

  // Everything the app looks up by name (`service:clicks`, `route:about`,
  // `template:index`, …). Components, helpers and modifiers are imported where
  // they are used.
  modules = {
    ...import.meta.glob('./router.ts', { eager: true }),
    ...import.meta.glob('./abilities/*.js', { eager: true }),
    ...import.meta.glob('./routes/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./services/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./templates/*.{gjs,gts}', { eager: true }),
    // The services that the addons inject by name.
    './services/abilities.js': AbilitiesService,
    './services/ember-sortable-internal-state.js': SortableStateService,
    './services/flash-messages.js': FlashMessagesService,
    './services/intl.js': IntlService,
    './services/keyboard.js': KeyboardService,
  };
}
