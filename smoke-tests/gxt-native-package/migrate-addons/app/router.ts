import EmberRouter from '@embroider/router';
import config from 'test-app/config/environment';

export default class Router extends EmberRouter {
  location = config.locationType;
  rootURL = config.rootURL;
}

Router.map(function () {
  // ember-simple-auth: `account` needs a session, `login` starts one.
  this.route('login');
  this.route('account');
  // One route for each of the other addons.
  this.route('async-data');
  this.route('can');
  this.route('changeset');
  this.route('class-resource');
  this.route('click-outside');
  this.route('composable-helpers');
  this.route('concurrency');
  this.route('flash');
  this.route('focus-trap');
  this.route('inflector');
  this.route('intl');
  this.route('keyboard');
  this.route('lifeline');
  this.route('modifier');
  this.route('power-select');
  this.route('primitives');
  this.route('reactiveweb');
  this.route('render-modifiers');
  this.route('resources');
  this.route('set-helper');
  this.route('sortable');
  this.route('string');
  this.route('tracked-toolbox');
});
