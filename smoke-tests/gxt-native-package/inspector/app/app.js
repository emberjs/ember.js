import Application from 'ember-strict-application-resolver';
import setupInspector from '@embroider/legacy-inspector-support/ember-source-4.12';

export default class App extends Application {
  // Everything the app looks up by name (`service:clicks`, `route:about`,
  // `template:index`, …). Components, helpers and modifiers are imported where
  // they are used.
  modules = {
    ...import.meta.glob('./router.ts', { eager: true }),
    ...import.meta.glob('./routes/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./services/*.{js,ts}', { eager: true }),
    ...import.meta.glob('./templates/*.{gjs,gts}', { eager: true }),
  };
  // Ember Inspector finds the app, and Ember's modules, through this.
  inspector = setupInspector(this);
}
