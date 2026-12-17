import { moduleFor } from 'internal-test-helpers';

import { LifecycleApp, doNotBubble } from '../../../routing/classic_lifecycle_app';

if (!import.meta.env?.UNSTABLE_EMBER_DROP_CLASSIC_FEATURES) {
  // `Route#send`, `templateName` and `controllerName` do not exist in a build
  // with UNSTABLE_EMBER_DROP_CLASSIC_FEATURES. Each scenario is logged and
  // checked against v7.4.2 as in routing/classic_lifecycle_test.js.
  let CLASSIC_FEATURE_SCENARIOS = {
    'send an action from the leaf route': async (app) => {
      await app.startAt('/a/b');
      app.send('a.b');
      await app.settle();
    },

    'send an action from a parent route': async (app) => {
      await app.startAt('/a/b');
      app.send('a');
      await app.settle();
    },

    'send an action that a parent route handles': async (app) => {
      await app.startAt('/a/b');
      app.when('a', 'ping', doNotBubble);
      app.send('a.b');
      await app.settle();
    },

    'send an action that no route handles': async (app) => {
      await app.startAt('/a/b');
      app.send('a.b', 'unhandled');
      await app.settle();
    },

    'send an action from a route that was left': async (app) => {
      await app.startAt('/a/b');
      await app.navigate('x.y');
      app.send('a.b');
      await app.settle();
    },

    'send an action in a loading substate': async (app) => {
      await app.startAt('/a/b');
      app.hold('slow', 'model');
      app.begin('slow');
      await app.settle();
      app.send('application');
      app.release('slow', 'model');
      await app.settle();
    },

    'send an action from beforeModel': async (app) => {
      await app.startAt('/a/b');
      app.when('x.y', 'beforeModel', ({ route }) => {
        route.send('ping', 'x.y');
      });
      await app.navigate('x.y');
    },

    "send an action from a parent's setupController": async (app) => {
      await app.startAt('/a/b');
      app.when('x', 'setupController', ({ route }) => {
        route.send('ping', 'x');
      });
      await app.navigate('x.y');
    },

    'send an action from deactivate': async (app) => {
      await app.startAt('/a/b');
      app.when('a.b', 'deactivate', ({ route }) => {
        route.send('ping', 'a.b');
      });
      await app.navigate('x.y');
    },

    'two routes that share a template and a controller': async (app) => {
      await app.startAt('/s1');
      await app.navigate('s2');
      await app.navigate('s1');
    },

    'first visit to a route with templateName and controllerName': async (app) => {
      await app.bootAt('/s1');
    },

    'from a route with templateName and controllerName to another route': async (app) => {
      await app.startAt('/s1');
      await app.navigate('a.b');
    },
  };

  class LifecycleTest extends LifecycleApp {}

  for (let [name, run] of Object.entries(CLASSIC_FEATURE_SCENARIOS)) {
    LifecycleTest.prototype[`@test ${name}`] = async function (assert) {
      await run(this);
      this.check(assert, name);
    };
  }

  moduleFor(
    'without UNSTABLE_EMBER_DROP_CLASSIC_FEATURES: Classic route lifecycle - the same as v7.4.2',
    LifecycleTest
  );
}
