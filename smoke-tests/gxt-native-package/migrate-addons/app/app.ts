import '@warp-drive/ember/install';
import Application from '@ember/application';
import compatModules from '@embroider/virtual/compat-modules';
import Resolver from 'ember-resolver';
import loadInitializers from 'ember-load-initializers';
import config from 'test-app/config/environment';
import { importSync, isDevelopingApp, macroCondition } from '@embroider/macros';
import setupInspector from '@embroider/legacy-inspector-support/ember-source-4.12';
import { extendResolver } from 'ember-can';
// The style sheets of ember-power-select and of the dropdown it opens.
import 'ember-basic-dropdown/styles';
import 'ember-power-select/styles';

if (macroCondition(isDevelopingApp())) {
  importSync('./deprecation-workflow');
}

export default class App extends Application {
  modulePrefix = config.modulePrefix;
  podModulePrefix = config.podModulePrefix;
  // ember-can: with its resolver, `ability:post` is app/abilities/post.ts.
  Resolver = extendResolver(Resolver.withModules(compatModules));
  inspector = setupInspector(this);
}

loadInitializers(App, config.modulePrefix, compatModules);
