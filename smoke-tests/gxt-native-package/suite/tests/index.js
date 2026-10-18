import QUnit from 'qunit';
import { setApplication } from '@ember/test-helpers';
import { start } from 'ember-qunit';
import App from '../app/app.js';
import config from '../app/config/environment.js';

// What the `test` environment of an Ember app sets: the router keeps the URL
// to itself, and each test starts its own instance of the app in the test
// container of tests/index.html.
config.locationType = 'none';
setApplication(App.create({ ...config.APP, autoboot: false, rootElement: '#ember-testing' }));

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

// The test isolation validation of ember-qunit: a test that leaves a timer
// of the run loop, a test waiter or a run loop behind fails. A test module
// reads the option when it calls setupTest(), so it is set before the test
// files are loaded, and the tests start once they are.
start({ setupTestIsolationValidation: true, startTests: false });

const files = import.meta.glob(['./*-test.{js,ts,gjs,gts}', '!./failing-test.gjs']);
for (const load of Object.values(files)) await load();
// Each test of tests/failing-test.gjs must fail, for the reason its name
// gives. The page runs them when its URL ends in `?failing`.
if (new URLSearchParams(location.search).has('failing')) await import('./failing-test.gjs');

QUnit.start();
