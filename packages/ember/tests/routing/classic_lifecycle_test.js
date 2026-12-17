import { moduleFor } from 'internal-test-helpers';
import { reject } from 'rsvp';

import {
  LifecycleApp,
  abort,
  doNotBubble,
  intermediateTo,
  redirectTo,
  redirectWithReplace,
  rejectWith,
  sortedJSON,
  throwError,
} from './classic_lifecycle_app';

const SCENARIOS = {
  // The first visit

  'first visit': async (app) => {
    await app.bootAt('/a/b');
  },

  'first visit to the index route': async (app) => {
    await app.bootAt('/');
  },

  "first visit to a parent's index route": async (app) => {
    await app.bootAt('/a');
  },

  'first visit with dynamic segments at three levels': async (app) => {
    await app.bootAt('/g/1/h/2/i');
  },

  'first visit with a query param in the URL': async (app) => {
    await app.bootAt('/q?page=2&sort=desc');
  },

  'first visit to a route with a slow model': async (app) => {
    app.hold('slow', 'model');
    await app.boot();
    let visit = app.beginVisit('/slow');
    await app.settle();
    app.release('slow', 'model');
    await visit;
    await app.settle();
  },

  'first visit to a route whose model rejects': async (app) => {
    app.when('broken', 'model', rejectWith('broken'));
    await app.bootAt('/broken');
  },

  'first visit redirected from beforeModel': async (app) => {
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    await app.bootAt('/redirector');
  },

  'first visit redirected from the redirect hook': async (app) => {
    app.when('redirector', 'redirect', redirectTo('x.y'));
    await app.bootAt('/redirector');
  },

  'first visit redirected from afterModel': async (app) => {
    app.when('redirector', 'afterModel', redirectTo('x.y'));
    await app.bootAt('/redirector');
  },

  'first visit aborted in beforeModel': async (app) => {
    app.when('redirector', 'beforeModel', abort);
    await app.bootAt('/redirector');
  },

  // Navigation between routes

  'nested to nested': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'sibling under a shared parent': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('a.c');
  },

  "child to its parent's index route": async (app) => {
    await app.startAt('/a/b');
    await app.navigate('a');
  },

  "parent's index route to a child": async (app) => {
    await app.startAt('/a');
    await app.navigate('a.b');
  },

  'to the route that is already current': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('a.b');
  },

  'same route with a new dynamic segment': async (app) => {
    await app.startAt('/a/d/1');
    await app.navigate('a.d', '2');
  },

  'same route with the same dynamic segment': async (app) => {
    await app.startAt('/a/d/1');
    await app.navigate('a.d', '1');
  },

  'parent with a new dynamic segment and a different child': async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.n', '2');
  },

  'parent with a new dynamic segment and the same child': async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', '2');
  },

  'grandparent with a new dynamic segment': async (app) => {
    await app.startAt('/g/1/h/1/i');
    await app.navigate('g.h.i', '2', '1');
  },

  'middle route with a new dynamic segment': async (app) => {
    await app.startAt('/g/1/h/1/i');
    await app.navigate('g.h.i', '1', '2');
  },

  'middle route with a new dynamic segment and a different leaf': async (app) => {
    await app.startAt('/g/1/h/1/i');
    await app.navigate('g.h.j', '1', '2');
  },

  'different leaf under unchanged dynamic parents': async (app) => {
    await app.startAt('/g/1/h/1/i');
    await app.navigate('g.h.j');
  },

  'transitionTo with a URL': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('/p/2/n');
  },

  'transitionTo with a model object': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('p.n', { id: '7', p_id: '7', label: 'given p(7)' });
  },

  'transitionTo with a model object for the route that is current': async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', { id: '7', p_id: '7', label: 'given p(7)' });
  },

  replaceWith: async (app) => {
    await app.startAt('/a/b');
    app.beginReplace('x.y');
    await app.settle();
  },

  'the URL changes': async (app) => {
    await app.startAt('/a/b');
    app.changeURL('/x/y');
    await app.settle();
  },

  'the URL changes to a new dynamic segment': async (app) => {
    await app.startAt('/p/1/m');
    app.changeURL('/p/2/m');
    await app.settle();
  },

  'refresh from the application route': async (app) => {
    await app.startAt('/a/b');
    app.beginRefresh();
    await app.settle();
  },

  'refresh from a parent route': async (app) => {
    await app.startAt('/a/b');
    app.beginRefresh('a');
    await app.settle();
  },

  'refresh of the leaf route': async (app) => {
    await app.startAt('/a/b');
    app.beginRefresh('a.b');
    await app.settle();
  },

  'refresh of a route with a dynamic segment': async (app) => {
    await app.startAt('/p/1/m');
    app.beginRefresh('p');
    await app.settle();
  },

  // Query params

  'query param with refreshModel': async (app) => {
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'query param without refreshModel': async (app) => {
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { sort: 'desc' } });
  },

  'query param with refreshModel set on the controller': async (app) => {
    await app.startAt('/q');
    app.setOnController('q', 'page', '2');
    await app.settle();
  },

  'query param without refreshModel set on the controller': async (app) => {
    await app.startAt('/q');
    app.setOnController('q', 'sort', 'desc');
    await app.settle();
  },

  'query param with replace set on the controller': async (app) => {
    await app.startAt('/q');
    app.setOnController('q', 'tab', 'two');
    await app.settle();
  },

  'to a route with a query param': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'leaving a route with a query param and coming back': async (app) => {
    await app.startAt('/q?page=2&sort=desc');
    await app.navigate('a.b');
    await app.navigate('q');
  },

  'the URL changes to a new query param': async (app) => {
    await app.startAt('/q');
    app.changeURL('/q?page=3');
    await app.settle();
  },

  // Redirects

  'redirect from beforeModel': async (app) => {
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from model': async (app) => {
    app.when('redirector', 'model', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from afterModel': async (app) => {
    app.when('redirector', 'afterModel', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from the redirect hook': async (app) => {
    app.when('redirector', 'redirect', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from activate': async (app) => {
    app.when('redirector', 'activate', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from setupController': async (app) => {
    app.when('redirector', 'setupController', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from the didTransition action': async (app) => {
    app.when('redirector', 'didTransition', redirectTo('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from the willTransition action': async (app) => {
    app.when('a.b', 'willTransition', redirectTo('a.c'), 1);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'redirect from beforeModel with replaceWith': async (app) => {
    app.when('redirector', 'beforeModel', redirectWithReplace('x.y'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'redirect from replaceWith with transitionTo': async (app) => {
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    await app.startAt('/a/b');
    app.beginReplace('redirector');
    await app.settle();
  },

  'redirect back to the route the transition left': async (app) => {
    app.when('redirector', 'beforeModel', redirectTo('a.b'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'two redirects in a row': async (app) => {
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    app.when('x', 'redirect', redirectTo('a.c'));
    await app.startAt('/a/b');
    await app.navigate('redirector');
  },

  'parent redirects into its child from beforeModel': async (app) => {
    app.when('a', 'beforeModel', redirectTo('a.c'), 1);
    await app.startAt('/x/y');
    await app.navigate('a');
  },

  'parent redirects into its child from afterModel': async (app) => {
    app.when('a', 'afterModel', redirectTo('a.c'), 1);
    await app.startAt('/x/y');
    await app.navigate('a');
  },

  'parent redirects into its child from the redirect hook': async (app) => {
    app.when('a', 'redirect', redirectTo('a.c'), 1);
    await app.startAt('/x/y');
    await app.navigate('a');
  },

  'index route redirects to a sibling from beforeModel': async (app) => {
    app.when('a.index', 'beforeModel', redirectTo('a.c'));
    await app.startAt('/x/y');
    await app.navigate('a');
  },

  'index route redirects to a sibling from the redirect hook': async (app) => {
    app.when('a.index', 'redirect', redirectTo('a.c'));
    await app.startAt('/x/y');
    await app.navigate('a');
  },

  'parent with a new dynamic segment redirects into another child from the redirect hook': async (
    app
  ) => {
    app.when('p', 'redirect', redirectTo('p.n'), 1);
    await app.startAt('/p/1/m');
    await app.navigate('p.m', '2');
  },

  'redirect to the same route with another dynamic segment': async (app) => {
    app.when('p', 'afterModel', redirectTo('p.m', '3'), 1);
    await app.startAt('/a/b');
    await app.navigate('p.m', '2');
  },

  // Aborts

  'abort from willTransition': async (app) => {
    app.when('a.b', 'willTransition', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort from the routeWillChange event': async (app) => {
    await app.startAt('/a/b');
    app.when('service', 'routeWillChange', abort, 1);
    await app.navigate('x.y');
  },

  'abort from beforeModel': async (app) => {
    app.when('x.y', 'beforeModel', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort from model': async (app) => {
    app.when('x.y', 'model', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort from afterModel': async (app) => {
    app.when('x.y', 'afterModel', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort from the redirect hook': async (app) => {
    app.when('x.y', 'redirect', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  "abort from a parent's afterModel": async (app) => {
    app.when('x', 'afterModel', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort from setupController': async (app) => {
    app.when('x.y', 'setupController', abort);
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'abort by the caller while a model loads': async (app) => {
    app.omit('loading');
    app.hold('slow', 'model');
    await app.startAt('/a/b');
    let transition = app.begin('slow');
    await app.settle();
    app.abort(transition);
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'abort from beforeModel, then retry': async (app) => {
    app.when('x.y', 'beforeModel', abort, 1);
    await app.startAt('/a/b');
    let transition = app.begin('x.y');
    await app.settle();
    app.retry(transition);
    await app.settle();
  },

  'abort from willTransition, then retry': async (app) => {
    app.when('a.b', 'willTransition', abort, 1);
    await app.startAt('/a/b');
    let transition = app.begin('x.y');
    await app.settle();
    app.retry(transition);
    await app.settle();
  },

  'a new transition replaces one whose model is loading': async (app) => {
    app.omit('loading');
    app.hold('slow', 'model');
    await app.startAt('/a/b');
    app.begin('slow');
    await app.settle();
    app.begin('x.y');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'a new transition to the same route replaces one whose model is loading': async (app) => {
    app.omit('loading');
    app.hold('slow', 'model');
    await app.startAt('/a/b');
    app.begin('slow');
    await app.settle();
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  // Loading substates

  'loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'loading substate for a slow beforeModel': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'beforeModel');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'beforeModel');
    await app.settle();
  },

  'loading substate for a slow afterModel': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'afterModel');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'afterModel');
    await app.settle();
  },

  'slow model with a loading action that does not bubble': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'loading', doNotBubble);
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model with no loading substate': async (app) => {
    app.omit('loading');
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow child under a parent with a loading substate': async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  'slow child under a parent without a loading substate': async (app) => {
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  'slow child with a sibling loading substate': async (app) => {
    app.define('p.n_loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  "parent's model changes while a different child loads": async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  "parent's model changes while the same child loads": async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.m', 'model');
    app.begin('p.m', '2');
    await app.settle();
    app.release('p.m', 'model');
    await app.settle();
  },

  "parent's model changes while a different child loads, with no loading substate under the parent":
    async (app) => {
      await app.startAt('/p/1/m');
      app.hold('p.n', 'model');
      app.begin('p.n', '2');
      await app.settle();
      app.release('p.n', 'model');
      await app.settle();
    },

  "parent's model changes again while its child loads": async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.begin('p.n', '3');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  'slow parent with a sibling loading substate': async (app) => {
    app.define('p_loading');
    await app.startAt('/a/b');
    app.hold('p', 'model');
    app.begin('p.m', '1');
    await app.settle();
    app.release('p', 'model');
    await app.settle();
  },

  'slow parent, then slow child': async (app) => {
    app.define('g.loading', 'g.h.loading');
    await app.startAt('/a/b');
    app.hold('g', 'model');
    app.hold('g.h', 'model');
    app.hold('g.h.i', 'model');
    app.begin('g.h.i', '1', '1');
    await app.settle();
    app.release('g', 'model');
    await app.settle();
    app.release('g.h', 'model');
    await app.settle();
    app.release('g.h.i', 'model');
    await app.settle();
  },

  'new transition from a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.begin('x.y');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'back to the route it left from a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.begin('a.b');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'abort by the caller in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    let transition = app.begin('slow');
    await app.settle();
    app.abort(transition);
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model rejects after the loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.fail('slow', 'model', 'too slow');
    await app.settle();
  },

  'first visit with a slow application model': async (app) => {
    app.hold('application', 'model');
    await app.boot();
    let visit = app.beginVisit('/a/b');
    await app.settle();
    app.release('application', 'model');
    await visit;
    await app.settle();
  },

  'first visit with a slow application model and an application_loading substate': async (app) => {
    app.define('application_loading');
    app.hold('application', 'model');
    await app.boot();
    let visit = app.beginVisit('/a/b');
    await app.settle();
    app.release('application', 'model');
    await visit;
    await app.settle();
  },

  // Error substates

  'error substate': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    await app.navigate('broken');
  },

  'error substate for a beforeModel that rejects': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'beforeModel', rejectWith('broken'));
    await app.navigate('broken');
  },

  'error substate for an afterModel that rejects': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'afterModel', rejectWith('broken'));
    await app.navigate('broken');
  },

  'error substate for a model hook that throws': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', throwError('broken'));
    await app.navigate('broken');
  },

  'error substate for a redirect hook that throws': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'redirect', throwError('broken'));
    await app.navigate('broken');
  },

  'model rejects with an error action that does not bubble': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.when('broken', 'error', doNotBubble);
    await app.navigate('broken');
  },

  'model rejects with an error action that redirects': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.when('broken', 'error', ({ test }) => {
      test.routerService.transitionTo('x.y');
      return false;
    });
    await app.navigate('broken');
  },

  'model rejects with no error substate': async (app) => {
    app.omit('error');
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    await app.navigate('broken');
  },

  'child rejects under a parent with an error substate': async (app) => {
    app.define('p.error');
    await app.startAt('/p/1/m');
    app.when('p.n', 'model', rejectWith('broken'));
    await app.navigate('p.n');
  },

  'child rejects under a parent without an error substate': async (app) => {
    await app.startAt('/p/1/m');
    app.when('p.n', 'model', rejectWith('broken'));
    await app.navigate('p.n');
  },

  'child rejects with a sibling error substate': async (app) => {
    app.define('p.n_error');
    await app.startAt('/p/1/m');
    app.when('p.n', 'model', rejectWith('broken'));
    await app.navigate('p.n');
  },

  "parent's model changes and its child rejects": async (app) => {
    app.define('p.error');
    await app.startAt('/p/1/m');
    app.when('p.n', 'model', rejectWith('broken'));
    await app.navigate('p.n', '2');
  },

  "parent's model changes and the same child rejects": async (app) => {
    app.define('p.error');
    await app.startAt('/p/1/m');
    app.when('p.m', 'model', rejectWith('broken'));
    await app.navigate('p.m', '2');
  },

  'parent rejects with a sibling error substate': async (app) => {
    app.define('p_error');
    await app.startAt('/a/b');
    app.when('p', 'model', rejectWith('broken'));
    await app.navigate('p.m', '1');
  },

  'parent rejects for a new dynamic segment': async (app) => {
    app.define('p.error', 'p_error');
    await app.startAt('/p/1/m');
    app.when('p', 'model', rejectWith('broken'));
    await app.navigate('p.m', '2');
  },

  'middle route rejects': async (app) => {
    app.define('g.error', 'g.h.error');
    await app.startAt('/g/1/h/1/i');
    app.when('g.h', 'model', rejectWith('broken'));
    await app.navigate('g.h.i', '1', '2');
  },

  'leaf rejects under two dynamic parents': async (app) => {
    app.define('g.error', 'g.h.error');
    await app.startAt('/g/1/h/1/i');
    app.when('g.h.j', 'model', rejectWith('broken'));
    await app.navigate('g.h.j', '1', '2');
  },

  'same error substate entered again with a new error': async (app) => {
    await app.startAt('/a/b');
    let attempt = 0;
    app.when('broken', 'model', () => reject({ message: `broken ${++attempt}` }));
    await app.navigate('broken');
    await app.navigate('broken');
  },

  'new transition from an error substate': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    await app.navigate('broken');
    await app.navigate('x.y');
  },

  'retry from an error substate': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'), 1);
    let transition = app.begin('broken');
    await app.settle();
    app.retry(transition);
    await app.settle();
  },

  'first visit to a route whose model rejects, with no error substate': async (app) => {
    app.omit('error');
    app.when('broken', 'model', rejectWith('broken'));
    await app.bootAt('/broken');
  },

  // Hooks that throw while routes are set up or torn down

  'activate throws on a route that is entered': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'activate', throwError('boom'));
    await app.navigate('x.y');
  },

  'setupController throws on a route that is entered': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'setupController', throwError('boom'));
    await app.navigate('x.y');
  },

  'setupController throws on a parent that is entered': async (app) => {
    await app.startAt('/a/b');
    app.when('x', 'setupController', throwError('boom'));
    await app.navigate('x.y');
  },

  'setupController throws with no error substate': async (app) => {
    app.omit('error');
    await app.startAt('/a/b');
    app.when('x.y', 'setupController', throwError('boom'));
    await app.navigate('x.y');
  },

  'setupController throws once, then the route is entered again': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'setupController', throwError('boom'), 1);
    await app.navigate('x.y');
    await app.navigate('x.y');
  },

  "setupController throws for a parent's new model with a different child": async (app) => {
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', throwError('boom'));
    await app.navigate('p.n', '2');
  },

  "setupController throws for a parent's new model with the same child": async (app) => {
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', throwError('boom'));
    await app.navigate('p.m', '2');
  },

  "setupController throws for a parent's new model while a different child loads": async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', throwError('boom'));
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  "setupController throws once for a parent's new model while a different child loads": async (
    app
  ) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', throwError('boom'), 1);
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  "setupController throws once for a parent's new model while the same child loads": async (
    app
  ) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', throwError('boom'), 1);
    app.hold('p.m', 'model');
    app.begin('p.m', '2');
    await app.settle();
    app.release('p.m', 'model');
    await app.settle();
  },

  'resetController throws on a route that is left': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'resetController', throwError('boom'));
    await app.navigate('x.y');
  },

  'deactivate throws on a route that is left': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'deactivate', throwError('boom'));
    await app.navigate('x.y');
  },

  'the willTransition action throws': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'willTransition', throwError('boom'));
    await app.navigate('x.y');
  },

  'the didTransition action throws': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'didTransition', throwError('boom'));
    await app.navigate('x.y');
  },

  "the error substate's setupController throws": async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.when('error', 'setupController', throwError('boom'));
    await app.navigate('broken');
  },

  "the loading substate's setupController throws": async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('loading', 'setupController', throwError('boom'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'setupController throws on the first visit': async (app) => {
    app.when('a.b', 'setupController', throwError('boom'));
    await app.bootAt('/a/b');
  },

  // More navigation

  'wildcard route on the first visit': async (app) => {
    await app.bootAt('/lost/some/where');
  },

  'wildcard route with a new path': async (app) => {
    await app.startAt('/lost/some/where');
    await app.navigate('/lost/else/where');
  },

  'first visit to a URL that matches no route': async (app) => {
    await app.bootAt('/nowhere');
  },

  'the URL changes to one that matches no route': async (app) => {
    await app.startAt('/a/b');
    app.changeURL('/nowhere');
    await app.settle();
  },

  'transitionTo with a URL that matches no route': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('/nowhere');
  },

  'transitionTo with the model object the route already has': async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', app.applicationInstance.lookup('controller:p').model);
  },

  'model hook returns null': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'model', () => null);
    await app.navigate('x.y');
  },

  'the app is destroyed': async (app) => {
    await app.startAt('/a/b');
    await app.destroyApp();
  },

  'the app is destroyed in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    await app.destroyApp();
  },

  'the app is destroyed while a model loads': async (app) => {
    app.omit('loading');
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    await app.destroyApp();
  },

  // More query params

  'query param with refreshModel and a slow model': async (app) => {
    await app.startAt('/q');
    app.hold('q', 'model');
    app.begin('q', { queryParams: { page: '2' } });
    await app.settle();
    app.release('q', 'model');
    await app.settle();
  },

  'query param set back to its default': async (app) => {
    await app.startAt('/q?page=2');
    await app.navigate('q', { queryParams: { page: '1' } });
  },

  'two query params change together': async (app) => {
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { page: '2', sort: 'desc' } });
  },

  'query param transition aborted from willTransition': async (app) => {
    await app.startAt('/q');
    app.when('q', 'willTransition', abort, 1);
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'redirect from beforeModel that only changes a query param': async (app) => {
    await app.startAt('/a/b');
    app.when('q', 'beforeModel', redirectTo('q', { queryParams: { sort: 'desc' } }), 1);
    await app.navigate('q');
  },

  "parent's query param with refreshModel changes under a child": async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', { queryParams: { filter: 'new' } });
  },

  "parent's query param set on its controller": async (app) => {
    await app.startAt('/p/1/m');
    app.setOnController('p', 'filter', 'new');
    await app.settle();
  },

  'query param and dynamic segment change together': async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', '2', { queryParams: { filter: 'new' } });
  },

  "child's query param is remembered for each parent model": async (app) => {
    await app.startAt('/p/1/m');
    await app.navigate('p.m', { queryParams: { tab: 'two' } });
    await app.navigate('p.m', '2');
    await app.navigate('p.m', '1');
  },

  // Redirects and aborts once a transition is under way or settling

  'redirect to a route with a slow model': async (app) => {
    await app.startAt('/a/b');
    app.when('redirector', 'beforeModel', redirectTo('slow'));
    app.hold('slow', 'model');
    app.begin('redirector');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model, then afterModel redirects': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'afterModel', redirectTo('x.y'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model, then the redirect hook redirects': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'redirect', redirectTo('x.y'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model, then afterModel aborts': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'afterModel', abort);
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow model, then setupController redirects': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'setupController', redirectTo('x.y'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'abort from the loading action': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'loading', abort);
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'redirect from the loading action': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('slow', 'loading', redirectTo('x.y'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'same target again from a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'refresh in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.beginRefresh();
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'redirect from resetController': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'resetController', redirectTo('a.c'), 1);
    await app.navigate('x.y');
  },

  'redirect from deactivate': async (app) => {
    await app.startAt('/a/b');
    app.when('a.b', 'deactivate', redirectTo('a.c'), 1);
    await app.navigate('x.y');
  },

  "redirect from a parent's setupController": async (app) => {
    await app.startAt('/a/b');
    app.when('x', 'setupController', redirectTo('a.c'));
    await app.navigate('x.y');
  },

  "redirect from setupController for a parent's new model": async (app) => {
    await app.startAt('/p/1/m');
    app.when('p', 'setupController', redirectTo('x.y'));
    await app.navigate('p.n', '2');
  },

  'redirect from setupController on the first visit': async (app) => {
    app.when('redirector', 'setupController', redirectTo('x.y'));
    await app.bootAt('/redirector');
  },

  'redirect from the routeWillChange event': async (app) => {
    await app.startAt('/a/b');
    app.when('service', 'routeWillChange', ({ test, transition }) => {
      if (transition.to?.name === 'x.y') {
        transition.abort();
        test.routerService.transitionTo('a.c');
      }
    });
    await app.navigate('x.y');
  },

  // The example in the documentation of `routeWillChange`: a route that keeps
  // the user on it.
  'abort from the routeWillChange event unless the target is under the route': async (app) => {
    await app.startAt('/a/b');
    app.when('service', 'routeWillChange', ({ transition }) => {
      if (!transition.to.find((info) => info.name === 'a')) {
        transition.abort();
      }
    });
    await app.navigate('x.y');
    await app.navigate('a.c');
  },

  'transitionTo from the routeDidChange event': async (app) => {
    await app.startAt('/a/b');
    app.when('service', 'routeDidChange', redirectTo('a.c'), 1);
    await app.navigate('x.y');
  },

  // intermediateTransitionTo called by the app

  'intermediateTransitionTo from the loading action': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.when('application', 'loading', intermediateTo('x.y'));
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'intermediateTransitionTo from the error action': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.when('application', 'error', intermediateTo('x.y'));
    await app.navigate('broken');
  },

  'intermediateTransitionTo from the error action with a model': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.when(
      'application',
      'error',
      intermediateTo('p.m', { id: '7', p_id: '7', label: 'given p(7)' })
    );
    await app.navigate('broken');
  },

  'intermediateTransitionTo while nothing else is happening': async (app) => {
    await app.startAt('/a/b');
    app.step('intermediateTransitionTo x.y', () => {
      app.routes.application.intermediateTransitionTo('x.y');
    });
    await app.settle();
    await app.navigate('a.c');
  },

  // Links

  'links on the first visit': async (app) => {
    app.withLinks();
    await app.bootAt('/a/b');
  },

  'click a link': async (app) => {
    app.withLinks();
    await app.startAt('/a/b');
    app.click('x.y');
    await app.settle();
  },

  'click the link to the current route': async (app) => {
    app.withLinks();
    await app.startAt('/a/b');
    app.click('a.b');
    await app.settle();
  },

  "click the link to the current route's parent": async (app) => {
    app.withLinks();
    await app.startAt('/a/b');
    app.click('a');
    await app.settle();
  },

  'click a link with a model': async (app) => {
    app.withLinks();
    await app.startAt('/p/1/m');
    app.click('p.m(2)');
    await app.settle();
  },

  'click a link with a query param': async (app) => {
    app.withLinks();
    await app.startAt('/q');
    app.click('q?page=2');
    await app.settle();
  },

  'click a link to a route with a slow model': async (app) => {
    app.withLinks();
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.click('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'click a link to a route with a slow model and no loading substate': async (app) => {
    app.withLinks();
    app.omit('loading');
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.click('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'click a link to a route whose model rejects': async (app) => {
    app.withLinks();
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.click('broken');
    await app.settle();
  },

  // An engine

  'first visit to a route of an engine': async (app) => {
    await app.bootAt('/blog/post/1');
  },

  'into an engine': async (app) => {
    await app.startAt('/a/b');
    await app.navigate('blog.post', '1');
  },

  "into an engine's index route": async (app) => {
    await app.startAt('/a/b');
    await app.navigate('blog');
  },

  'between two routes of an engine': async (app) => {
    await app.startAt('/blog');
    await app.navigate('blog.post', '1');
  },

  'new dynamic segment in an engine': async (app) => {
    await app.startAt('/blog/post/1');
    await app.navigate('blog.post', '2');
  },

  'out of an engine': async (app) => {
    await app.startAt('/blog/post/1');
    await app.navigate('a.b');
  },

  'slow model in an engine': async (app) => {
    await app.startAt('/a/b');
    app.hold('blog.post', 'model');
    app.begin('blog.post', '1');
    await app.settle();
    app.release('blog.post', 'model');
    await app.settle();
  },

  'slow model in an engine that has a loading substate': async (app) => {
    app.define('blog.loading');
    await app.startAt('/a/b');
    app.hold('blog.post', 'model');
    app.begin('blog.post', '1');
    await app.settle();
    app.release('blog.post', 'model');
    await app.settle();
  },

  'model rejects in an engine': async (app) => {
    await app.startAt('/a/b');
    app.when('blog.post', 'model', rejectWith('broken'));
    await app.navigate('blog.post', '1');
  },

  'model rejects in an engine that has an error substate': async (app) => {
    app.define('blog.error');
    await app.startAt('/a/b');
    app.when('blog.post', 'model', rejectWith('broken'));
    await app.navigate('blog.post', '1');
  },

  'redirect out of an engine from beforeModel': async (app) => {
    await app.startAt('/a/b');
    app.when('blog.post', 'beforeModel', redirectTo('x.y'));
    await app.navigate('blog.post', '1');
  },

  'into an engine that loads lazily': async (app) => {
    app.holdEngine();
    await app.startAt('/a/b');
    app.begin('blog.post', '1');
    await app.settle();
    app.releaseEngine();
    await app.settle();
  },

  'first visit to a route of an engine that loads lazily': async (app) => {
    app.holdEngine();
    await app.boot();
    let visit = app.beginVisit('/blog/post/1');
    await app.settle();
    app.releaseEngine();
    await visit;
    await app.settle();
  },

  'a new transition replaces one into an engine that is loading': async (app) => {
    app.holdEngine();
    await app.startAt('/a/b');
    app.begin('blog.post', '1');
    await app.settle();
    app.begin('x.y');
    await app.settle();
    app.releaseEngine();
    await app.settle();
  },

  // Route#refresh, which is a different path from the router service's refresh

  'Route#refresh on the leaf route': async (app) => {
    await app.startAt('/a/b');
    app.refreshRoute('a.b');
    await app.settle();
  },

  'Route#refresh on a parent route': async (app) => {
    await app.startAt('/a/b');
    app.refreshRoute('a');
    await app.settle();
  },

  'Route#refresh on a route that was left': async (app) => {
    await app.startAt('/x/y');
    await app.navigate('a.b');
    app.refreshRoute('x.y');
    await app.settle();
  },

  'Route#refresh on a route that was never visited': async (app) => {
    await app.startAt('/a/b');
    app.refreshRoute('x.y');
    await app.settle();
  },

  'Route#refresh in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.refreshRoute('application');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  // The transition object

  'transition with method replace': async (app) => {
    await app.startAt('/a/b');
    app.step('transitionTo x.y with method replace', () =>
      app.routerService.transitionTo('x.y').method('replace')
    );
    await app.settle();
  },

  'transition with method replace that is redirected': async (app) => {
    await app.startAt('/a/b');
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    app.step('transitionTo redirector with method replace', () =>
      app.routerService.transitionTo('redirector').method('replace')
    );
    await app.settle();
  },

  'transition with method null': async (app) => {
    await app.startAt('/a/b');
    app.step('transitionTo x.y with method null', () =>
      app.routerService.transitionTo('x.y').method(null)
    );
    await app.settle();
  },

  'catch, finally and promise of a transition that completes': async (app) => {
    await app.startAt('/a/b');
    app.observe(app.begin('x.y'));
    await app.settle();
  },

  'catch, finally and promise of a transition that is aborted': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', abort);
    app.observe(app.begin('x.y'));
    await app.settle();
  },

  'catch, finally and promise of a transition that is redirected': async (app) => {
    await app.startAt('/a/b');
    app.when('redirector', 'afterModel', redirectTo('x.y'));
    app.observe(app.begin('redirector'));
    await app.settle();
  },

  'catch, finally and promise of a transition into an error substate': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    app.observe(app.begin('broken'));
    await app.settle();
  },

  'followRedirects of a transition that is redirected twice': async (app) => {
    await app.startAt('/a/b');
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    app.when('x', 'redirect', redirectTo('a.c'));
    let transition = app.begin('redirector');
    app.track('followRedirects', transition.followRedirects());
    await app.settle();
  },

  'followRedirects of a transition that is aborted': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'afterModel', abort);
    let transition = app.begin('x.y');
    app.track('followRedirects', transition.followRedirects());
    await app.settle();
  },

  'transition data is kept for a retry': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', ({ test, transition }) => {
      test.log.push(`transition data ${sortedJSON(transition.data)}`);
      if (transition.data.attempts === undefined) {
        transition.data.attempts = 1;
        transition.abort();
      }
    });
    let transition = app.begin('x.y');
    await app.settle();
    app.retry(transition);
    await app.settle();
  },

  'an action triggered on the transition from beforeModel': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', ({ transition }) => {
      transition.trigger(false, 'ping', 'the transition');
    });
    await app.navigate('x.y');
  },

  'an action triggered on the transition from setupController': async (app) => {
    await app.startAt('/a/b');
    app.when('x', 'setupController', ({ transition }) => {
      transition.trigger(false, 'ping', 'the transition');
    });
    await app.navigate('x.y');
  },

  // What the router service answers

  // Recognising a URL is tested in recognize_test.js, but not for an engine.
  'recognize for a route of an engine': async (app) => {
    await app.startAt('/a/b');
    app.recognize('/blog/post/1');
    await app.settle();
  },

  recognizeAndLoad: async (app) => {
    await app.startAt('/a/b');
    await app.beginRecognizeAndLoad('/p/2/n');
    await app.settle();
  },

  'recognizeAndLoad for the routes that are current': async (app) => {
    await app.startAt('/p/1/m');
    await app.beginRecognizeAndLoad('/p/1/m');
    await app.settle();
  },

  'recognizeAndLoad for a route with a slow model': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    let loading = app.beginRecognizeAndLoad('/slow');
    await app.settle();
    app.release('slow', 'model');
    await loading;
    await app.settle();
  },

  'recognizeAndLoad for a route whose model rejects': async (app) => {
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    await app.beginRecognizeAndLoad('/broken');
    await app.settle();
  },

  'recognizeAndLoad for a route that redirects': async (app) => {
    await app.startAt('/a/b');
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    await app.beginRecognizeAndLoad('/redirector');
    await app.settle();
  },

  'isActive in a loading substate': async (app) => {
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    let service = app.routerService;
    app.ask('isActive a.b', () => service.isActive('a.b'));
    app.ask('isActive a', () => service.isActive('a'));
    app.ask('isActive slow', () => service.isActive('slow'));
    app.ask('isActive loading', () => service.isActive('loading'));
    app.release('slow', 'model');
    await app.settle();
  },

  // buildRouteInfoMetadata

  'route info metadata on the first visit': async (app) => {
    app.withMetadata();
    await app.bootAt('/a/b');
  },

  'route info metadata between nested routes': async (app) => {
    app.withMetadata();
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'route info metadata with a new dynamic segment': async (app) => {
    app.withMetadata();
    await app.startAt('/p/1/m');
    await app.navigate('p.n', '2');
  },

  'route info metadata through a loading substate': async (app) => {
    app.withMetadata();
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  // What a route can read in each hook

  'what routes can read on the first visit': async (app) => {
    app.probe();
    await app.bootAt('/p/1/m');
  },

  'what routes can read between nested routes': async (app) => {
    app.probe();
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'what routes can read when a parent gets a new dynamic segment and a different child': async (
    app
  ) => {
    app.probe();
    await app.startAt('/p/1/m');
    await app.navigate('p.n', '2');
  },

  'what routes can read when a parent gets a new dynamic segment and the same child': async (
    app
  ) => {
    app.probe();
    await app.startAt('/p/1/m');
    await app.navigate('p.m', '2');
  },

  'what routes can read when a query param with refreshModel changes': async (app) => {
    app.probe();
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'what routes can read on a refresh': async (app) => {
    app.probe();
    await app.startAt('/p/1/m');
    app.beginRefresh('p');
    await app.settle();
  },

  'what routes can read through a loading substate under a parent': async (app) => {
    app.probe();
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  'what routes can read on the way into an error substate': async (app) => {
    app.probe();
    app.define('p.error');
    await app.startAt('/p/1/m');
    app.when('p.n', 'model', rejectWith('broken'));
    await app.navigate('p.n', '2');
  },

  'what routes can read when afterModel redirects': async (app) => {
    app.probe();
    await app.startAt('/a/b');
    app.when('redirector', 'afterModel', redirectTo('x.y'));
    await app.navigate('redirector');
  },

  'what routes can read on the way into an engine': async (app) => {
    app.probe();
    await app.startAt('/a/b');
    await app.navigate('blog.post', '1');
  },

  // Model hooks that return native promises, as `async` methods do

  'first visit with async model hooks': async (app) => {
    app.asyncHooks();
    await app.bootAt('/a/b');
  },

  'nested to nested with async model hooks': async (app) => {
    app.asyncHooks();
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'parent with a new dynamic segment and a different child, with async model hooks': async (
    app
  ) => {
    app.asyncHooks();
    await app.startAt('/p/1/m');
    await app.navigate('p.n', '2');
  },

  'redirect from beforeModel with async model hooks': async (app) => {
    app.asyncHooks();
    await app.startAt('/a/b');
    app.when('redirector', 'beforeModel', redirectTo('x.y'));
    await app.navigate('redirector');
  },

  'query param with refreshModel and async model hooks': async (app) => {
    app.asyncHooks();
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'model hook that throws in an async method': async (app) => {
    app.asyncHooks();
    await app.startAt('/a/b');
    app.when('broken', 'model', throwError('broken'));
    await app.navigate('broken');
  },

  'loading substate for a slow native promise': async (app) => {
    await app.startAt('/a/b');
    app.holdNative('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'slow native promise with no loading substate': async (app) => {
    app.omit('loading');
    await app.startAt('/a/b');
    app.holdNative('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  "parent's model changes while a different child loads a native promise": async (app) => {
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.holdNative('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  'slow native promise rejects after the loading substate': async (app) => {
    await app.startAt('/a/b');
    app.holdNative('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.fail('slow', 'model', 'too slow');
    await app.settle();
  },

  'a new transition replaces one whose native promise is loading': async (app) => {
    app.omit('loading');
    await app.startAt('/a/b');
    app.holdNative('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.begin('x.y');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  // Work that hooks schedule on the run loop

  'work scheduled from hooks on the first visit': async (app) => {
    app.scheduleFromHooks();
    await app.bootAt('/a/b');
  },

  'work scheduled from hooks between nested routes': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/a/b');
    await app.navigate('x.y');
  },

  'work scheduled from hooks when a parent gets a new dynamic segment': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/p/1/m');
    await app.navigate('p.n', '2');
  },

  'work scheduled from hooks when a query param with refreshModel changes': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/q');
    await app.navigate('q', { queryParams: { page: '2' } });
  },

  'work scheduled from hooks through a loading substate': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/a/b');
    app.hold('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'work scheduled from hooks through a loading substate for a native promise': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/a/b');
    app.holdNative('slow', 'model');
    app.begin('slow');
    await app.settle();
    app.release('slow', 'model');
    await app.settle();
  },

  'work scheduled from hooks on the way into an error substate': async (app) => {
    app.scheduleFromHooks();
    await app.startAt('/a/b');
    app.when('broken', 'model', rejectWith('broken'));
    await app.navigate('broken');
  },

  // Links that take a dynamic segment from the current route

  'links without a model on the first visit': async (app) => {
    app.withLinks();
    await app.bootAt('/p/1/m');
  },

  'click a link without a model': async (app) => {
    app.withLinks();
    await app.startAt('/p/1/m');
    app.click('p.n');
    await app.settle();
  },

  "links without a model when the parent's dynamic segment changes": async (app) => {
    app.withLinks();
    await app.startAt('/p/1/m');
    await app.navigate('p.m', '2');
  },

  'links without a model while a child loads': async (app) => {
    app.withLinks();
    app.define('p.loading');
    await app.startAt('/a/b');
    app.hold('p.n', 'model');
    app.begin('p.n', '1');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  "links without a model while a child loads and the parent's dynamic segment changes": async (
    app
  ) => {
    app.withLinks();
    app.define('p.loading');
    await app.startAt('/p/1/m');
    app.hold('p.n', 'model');
    app.begin('p.n', '2');
    await app.settle();
    app.release('p.n', 'model');
    await app.settle();
  },

  // A transition that is kept and retried after the app has gone elsewhere,
  // as an app does when it sends the user to log in first

  'retry after going elsewhere': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', abort, 1);
    let transition = app.begin('x.y');
    await app.settle();
    await app.navigate('a.c');
    app.retry(transition);
    await app.settle();
  },

  'retry of a redirected transition after the redirect has completed': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', redirectTo('a.c'), 1);
    let transition = app.begin('x.y');
    await app.settle();
    app.retry(transition);
    await app.settle();
  },

  'retry with a dynamic segment and a query param after going elsewhere': async (app) => {
    await app.startAt('/a/b');
    app.when('p.n', 'beforeModel', abort, 1);
    let transition = app.begin('p.n', '2', { queryParams: { filter: 'new' } });
    await app.settle();
    await app.navigate('x.y');
    app.retry(transition);
    await app.settle();
  },

  'retry with method replace after going elsewhere': async (app) => {
    await app.startAt('/a/b');
    app.when('x.y', 'beforeModel', abort, 1);
    let transition = app.step('transitionTo x.y with method replace', () =>
      app.routerService.transitionTo('x.y').method('replace')
    );
    await app.settle();
    await app.navigate('a.c');
    app.retry(transition);
    await app.settle();
  },

  'retry of a transition that completed, after going elsewhere': async (app) => {
    await app.startAt('/a/b');
    let transition = app.begin('x.y');
    await app.settle();
    await app.navigate('a.c');
    app.retry(transition);
    await app.settle();
  },
};

// An engine that loads lazily
//
// A route of an engine that has not loaded holds its transition up until the
// engine loads. In v7.4.2 the hooks of such a route ran in the same order,
// among the hooks of another transition, as those of a route that did not
// have to load. These scenarios redirect, abort or start a second transition
// around the moment the engine loads, which is where that order shows.

// Logs how the first visit's own transition ends. The promise that `visit`
// returns follows redirects, so it does not show that.
function trackFirstTransition(app) {
  app.when(
    'service',
    'routeWillChange',
    ({ test, transition }) => {
      test.track('the first transition', transition);
    },
    1
  );
}

// Starts at /a/b with the engine not loaded, runs `start`, waits until
// nothing but the engine is missing, and then lets the engine load.
async function whileEngineLoads(app, start) {
  app.holdEngine();
  await app.startAt('/a/b');
  start();
  await app.settle();
  app.releaseEngine();
  await app.settle();
}

// The same for a first visit.
async function firstVisitWhileEngineLoads(app, url) {
  app.holdEngine();
  trackFirstTransition(app);
  await app.boot();
  let visit = app.beginVisit(url);
  await app.settle();
  app.releaseEngine();
  await visit;
  await app.settle();
}

// The ways into the route blog.post of an engine that loads lazily.
const WAYS_INTO_A_LAZY_ENGINE = {
  'into an engine that loads lazily': (app) =>
    whileEngineLoads(app, () => app.begin('blog.post', '1')),

  'by URL into an engine that loads lazily': (app) =>
    whileEngineLoads(app, () => app.begin('/blog/post/1')),

  'first visit to a route of an engine that loads lazily': (app) =>
    firstVisitWhileEngineLoads(app, '/blog/post/1'),
};

for (let [way, enter] of Object.entries(WAYS_INTO_A_LAZY_ENGINE)) {
  for (let route of ['blog', 'blog.post']) {
    for (let hook of ['beforeModel', 'afterModel']) {
      SCENARIOS[`${way}, ${route} redirects from ${hook}`] = async (app) => {
        app.when(route, hook, redirectTo('x.y'));
        await enter(app);
      };
    }
  }
}

Object.assign(SCENARIOS, {
  'by URL into an engine that loads lazily':
    WAYS_INTO_A_LAZY_ENGINE['by URL into an engine that loads lazily'],

  'slow model in an engine that loads lazily and has a loading substate': async (app) => {
    app.define('blog.loading');
    app.hold('blog.post', 'model');
    await whileEngineLoads(app, () => app.begin('blog.post', '1'));
    app.release('blog.post', 'model');
    await app.settle();
  },

  'model rejects in an engine that loads lazily and has an error substate': async (app) => {
    app.define('blog.error');
    app.when('blog.post', 'model', rejectWith('broken'));
    await whileEngineLoads(app, () => app.begin('blog.post', '1'));
  },

  "redirect to another route of an engine that loads lazily, from the engine's beforeModel": async (
    app
  ) => {
    app.when('blog', 'beforeModel', redirectTo('blog.post', '2'), 1);
    await whileEngineLoads(app, () => app.begin('blog.post', '1'));
  },

  "redirect to another route of an engine that loads lazily, from the engine's afterModel": async (
    app
  ) => {
    app.when('blog', 'afterModel', redirectTo('blog.post', '2'), 1);
    await whileEngineLoads(app, () => app.begin('blog.post', '1'));
  },

  'the caller aborts a transition into an engine that is loading': async (app) => {
    app.holdEngine();
    await app.startAt('/a/b');
    let transition = app.begin('blog.post', '1');
    await app.settle();
    app.abort(transition);
    await app.settle();
    app.releaseEngine();
    await app.settle();
  },

  'a second transition into an engine that is loading': async (app) => {
    app.holdEngine();
    await app.startAt('/a/b');
    app.begin('blog.post', '1');
    await app.settle();
    app.begin('blog.post', '2');
    await app.settle();
    app.releaseEngine();
    await app.settle();
  },

  'an engine fails to load': async (app) => {
    app.holdEngine();
    await app.startAt('/a/b');
    app.begin('blog.post', '1');
    await app.settle();
    app.failEngine('offline');
    await app.settle();
  },

  'an engine fails to load on the first visit': async (app) => {
    app.holdEngine();
    trackFirstTransition(app);
    await app.boot();
    app.beginVisit('/blog/post/1');
    await app.settle();
    app.failEngine('offline');
    await app.settle();
  },

  'the engine loads while the application model is slow, on the first visit, and blog redirects from beforeModel':
    async (app) => {
      app.holdEngine();
      app.hold('application', 'model');
      app.when('blog', 'beforeModel', redirectTo('x.y'));
      trackFirstTransition(app);
      await app.boot();
      let visit = app.beginVisit('/blog/post/1');
      await app.settle();
      app.releaseEngine();
      await app.settle();
      app.release('application', 'model');
      await visit;
      await app.settle();
    },

  'recognizeAndLoad for a route of an engine that loads lazily': (app) =>
    whileEngineLoads(app, () => app.beginRecognizeAndLoad('/blog/post/1')),
});

class LifecycleTest extends LifecycleApp {}

for (let [name, run] of Object.entries(SCENARIOS)) {
  LifecycleTest.prototype[`@test ${name}`] = async function (assert) {
    await run(this);
    this.check(assert, name);
  };
}

moduleFor('Classic route lifecycle - the same as v7.4.2', LifecycleTest);

// The scenarios above log that a transition's promise resolves. These tests
// check what it resolves with, which is the one place where the classic
// lifecycle is different from v7.4.2 on purpose.
moduleFor(
  'Classic route lifecycle - what a transition resolves with',
  class extends LifecycleApp {
    // v7.4.2 resolved the promise of a completed transition with the `Route`
    // instance of the leaf route. That value was never documented. A route is
    // now whatever its route manager makes of it, so the router has no value
    // that would mean the same for every route, and the promise resolves with
    // `undefined`.
    async ['@test a completed transition resolves with undefined, intentionally unlike v7.4.2'](
      assert
    ) {
      await this.startAt('/a/b');
      let service = this.routerService;

      assert.strictEqual(await service.transitionTo('x.y'), undefined, 'transitionTo');
      assert.strictEqual(await service.transitionTo('/q'), undefined, 'transitionTo with a URL');
      assert.strictEqual(
        await service.transitionTo({ queryParams: { page: '2' } }),
        undefined,
        'a query param with refreshModel'
      );
      assert.strictEqual(await service.refresh(), undefined, 'refresh');
      assert.strictEqual(await service.replaceWith('a.b'), undefined, 'replaceWith');

      this.when('redirector', 'beforeModel', redirectTo('x.y'));
      assert.strictEqual(
        await service.transitionTo('redirector').followRedirects(),
        undefined,
        'followRedirects after a redirect'
      );

      let aborted = service.transitionTo('a.b');
      aborted.abort();
      await aborted.catch(() => {});
      assert.strictEqual(await aborted.retry(), undefined, 'retry of an aborted transition');

      await this.idle();
    }

    // A transition that has no route to resolve never reaches the code that
    // picks the value above. It resolves with the router's own state object, on
    // v7.4.2 and now.
    async ['@test a transition that changes no route resolves with the transition state, as in v7.4.2'](
      assert
    ) {
      await this.startAt('/q');
      let service = this.routerService;

      let sameRoute = await service.transitionTo('q');
      assert.true(Array.isArray(sameRoute.routeInfos), 'to the route that is already current');

      let queryParamOnly = await service.transitionTo({ queryParams: { sort: 'desc' } });
      assert.true(Array.isArray(queryParamOnly.routeInfos), 'a query param without refreshModel');

      await this.idle();
    }
  }
);
