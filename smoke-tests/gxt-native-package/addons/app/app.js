import Application from 'ember-strict-application-resolver';
import ContentEditableModifier from 'ember-content-editable-modifier/modifiers/content-editable';
import PageTitleService from 'ember-page-title/services/page-title';
import PortalService from 'ember-stargate/services/-portal';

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
    // ember-stargate) and `modifier:content-editable` (the template of
    // ember-content-editable, which writes `{{content-editable}}` and does
    // not import it).
    './services/page-title.js': PageTitleService,
    './services/-portal.js': PortalService,
    './modifiers/content-editable.js': ContentEditableModifier,
  };
}
