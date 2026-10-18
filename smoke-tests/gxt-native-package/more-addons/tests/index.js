import QUnit from 'qunit';
import { setApplication } from '@ember/test-helpers';
import { setTesting } from '@embroider/macros/src/addon/runtime';
import { start } from 'ember-qunit';
import App from '../app/app.js';
import config from '../app/config/environment.js';
import './counter-test.gjs';
import './navigation-test.js';
import './more-addons-test.gjs';
import './power-select-test.gjs';

// What the `test` environment of an Ember app sets: the router keeps the URL
// to itself, and each test starts its own instance of the app in the test
// container of tests/index.html.
config.locationType = 'none';
setApplication(App.create({ ...config.APP, autoboot: false, rootElement: '#ember-testing' }));
// What the `isTesting()` macro of @embroider/macros answers in the addons and
// in app/services/session.js: ember-simple-auth keeps the session of a test
// in memory and does not reload the page when it ends.
setTesting(true);

// The result `npm test` (tests/run.mjs) waits for and prints.
const tests = [];
QUnit.on('testEnd', (test) => {
  tests.push({
    name: test.fullName.join(' > '),
    status: test.status,
    errors: test.errors.map((error) => error.message),
  });
});
QUnit.on('runEnd', (run) => {
  window.testRun = { status: run.status, counts: run.testCounts, tests };
});

start();
