import '@warp-drive/ember/install';
import Application from 'test-app/app';
import config from 'test-app/config/environment';
import * as QUnit from 'qunit';
import { setApplication } from '@ember/test-helpers';
import { setup } from 'qunit-dom';
import { start as qunitStart, setupEmberOnerrorValidation } from 'ember-qunit';

// The components, helpers and modifiers of the app. A template tagged with
// `hbs` names one without importing it.
const invokables = import.meta.glob<{ default?: object }>(
  ['../app/{components,helpers,modifiers}/**/*.{js,ts,gjs,gts}', '!../app/**/*.d.ts'],
  { eager: true }
);

export function start() {
  const application = Application.create(config.APP);
  // `../app/components/user/card.gts` is `component:user/card`, which is
  // what `<User::Card />` looks up.
  for (const [file, { default: invokable }] of Object.entries(invokables)) {
    const [, type, name] = /^\.\.\/app\/(component|helper|modifier)s\/(.+)\.\w+$/.exec(file) ?? [];
    if (type && name && invokable) application.register(`${type}:${name}`, invokable);
  }
  setApplication(application);

  setup(QUnit.assert);
  setupEmberOnerrorValidation();

  qunitStart();
}
