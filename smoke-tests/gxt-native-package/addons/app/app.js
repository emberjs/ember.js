import Application from 'ember-strict-application-resolver';
import ContentEditableModifier from 'ember-content-editable-modifier/modifiers/content-editable';
import PageTitleService from 'ember-page-title/services/page-title';
import PikadayInput from 'ember-pikaday/components/pikaday-input';
import PikadayModifier from 'ember-pikaday/modifiers/pikaday';
import PortalService from 'ember-stargate/services/-portal';
// Style sheets of addons: the one ember-pikaday has in the `exports` of its
// package.json, and app/styles/app.css, which imports another.
import 'ember-pikaday/pikaday.css';
import './styles/app.css';

export default class App extends Application {
  // Everything the app looks up by name (`service:clicks`, `route:about`,
  // `template:index`, …). Components, helpers and modifiers are imported where
  // they are used.
  modules = {
    ...import.meta.glob('./router.ts', { eager: true }),
    ...import.meta.glob('./routes/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./services/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./templates/*.{gjs,gts}', { eager: true }),
    // What the addons look up by name: `service:page-title` (the `pageTitle`
    // helper of ember-page-title), `service:-portal` (the components of
    // ember-stargate), `modifier:content-editable` (the template of
    // ember-content-editable, which writes `{{content-editable}}` and does
    // not import it), and `component:pikaday-input` with `modifier:pikaday`
    // (the templates of ember-pikaday, which write `<PikadayInput>` and
    // `{{pikaday}}`).
    './services/page-title.js': PageTitleService,
    './services/-portal.js': PortalService,
    './modifiers/content-editable.js': ContentEditableModifier,
    './components/pikaday-input.js': PikadayInput,
    './modifiers/pikaday.js': PikadayModifier,
  };
}
