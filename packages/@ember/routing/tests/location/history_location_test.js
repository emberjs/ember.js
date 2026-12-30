import HistoryLocation from '@ember/routing/history-location';
import { moduleFor, AbstractTestCase, buildOwner, runDestroy } from 'internal-test-helpers';

let FakeHistory, HistoryTestLocation, owner, location;

function createLocation(props) {
  owner = buildOwner();
  owner.register('location:history', HistoryTestLocation);
  location = owner.lookup('location:history');
  Object.assign(location, props);
}

function mockBrowserLocation(path) {
  // This is a neat trick to auto-magically extract the hostname from any
  // url by letting the browser do the work ;)
  let tmp = document.createElement('a');
  tmp.href = path;

  let protocol = !tmp.protocol || tmp.protocol === ':' ? 'http' : tmp.protocol;
  let pathname = tmp.pathname.match(/^\//) ? tmp.pathname : '/' + tmp.pathname;

  return {
    hash: tmp.hash,
    host: tmp.host || 'localhost',
    hostname: tmp.hostname || 'localhost',
    href: tmp.href,
    pathname: pathname,
    port: tmp.port || '',
    protocol: protocol,
    search: tmp.search,
  };
}

moduleFor(
  'HistoryLocation',
  class extends AbstractTestCase {
    constructor() {
      super();

      FakeHistory = {
        state: null,
        _states: [],
        replaceState(state) {
          this.state = state;
          this._states[0] = state;
        },
        pushState(state) {
          this.state = state;
          this._states.unshift(state);
        },
      };

      HistoryTestLocation = class extends HistoryLocation {
        history = FakeHistory;
      };
    }

    teardown() {
      runDestroy(owner);
      owner = location = null;
    }

    ['@test HistoryLocation initState does not get fired on creation'](assert) {
      HistoryTestLocation = class extends HistoryTestLocation {
        initState() {
          assert.step('initState');
        }
      };

      createLocation();

      assert.verifySteps([]);
    }

    ['@test <base> with href sets `baseURL`'](assert) {
      assert.expect(1);

      let base = document.createElement('base');
      base.setAttribute('href', '/foo/');

      document.head.appendChild(base);

      try {
        createLocation();
        location.initState();

        assert.strictEqual(location.baseURL, '/foo/');
      } finally {
        document.head.removeChild(base);
      }
    }

    ['@test <base> without href is ignored'](assert) {
      assert.expect(1);

      let base = document.createElement('base');
      base.setAttribute('target', '_parent');

      document.head.appendChild(base);

      try {
        createLocation();
        location.initState();

        assert.strictEqual(location.baseURL, '');
      } finally {
        document.head.removeChild(base);
      }
    }

    ['@test base URL is removed when retrieving the current pathname'](assert) {
      assert.expect(1);

      createLocation({
        location: mockBrowserLocation('/base/foo/bar'),
        baseURL: '/base/',
      });
      location.initState();

      assert.equal(location.getURL(), '/foo/bar');
    }

    ['@test base URL is preserved when moving around'](assert) {
      assert.expect(2);

      createLocation({
        location: mockBrowserLocation('/base/foo/bar'),
        baseURL: '/base/',
      });
      location.initState();
      location.setURL('/one/two');

      assert.equal(location.history.state.path, '/base/one/two');
      assert.ok(location.history.state.uuid);
    }

    ['@test setURL continues to set even with a null state (iframes may set this)'](assert) {
      createLocation();
      location.initState();

      FakeHistory.pushState(null);
      location.setURL('/three/four');

      assert.equal(location.history.state.path, '/three/four');
      assert.ok(location.history.state.uuid);
    }

    ['@test replaceURL continues to set even with a null state (iframes may set this)'](assert) {
      createLocation();
      location.initState();

      FakeHistory.pushState(null);
      location.replaceURL('/three/four');

      assert.equal(location.history.state.path, '/three/four');
      assert.ok(location.history.state.uuid);
    }

    ['@test HistoryLocation.getURL() returns the current url, excluding both rootURL and baseURL'](
      assert
    ) {
      createLocation({
        location: mockBrowserLocation('/base/foo/bar'),
        rootURL: '/app/',
        baseURL: '/base/',
      });

      assert.equal(location.getURL(), '/foo/bar');
    }

    ['@test HistoryLocation.getURL() returns the current url, does not remove rootURL if its not at start of url'](
      assert
    ) {
      createLocation({
        location: mockBrowserLocation('/foo/bar/baz'),
        rootURL: '/bar/',
      });

      assert.equal(location.getURL(), '/foo/bar/baz');
    }

    ['@test HistoryLocation.getURL() will not remove the rootURL when only a partial match'](
      assert
    ) {
      createLocation({
        location: mockBrowserLocation('/bars/baz'),
        rootURL: '/bar/',
      });

      assert.equal(location.getURL(), '/bars/baz');
    }

    ['@test HistoryLocation.getURL() returns the current url, does not remove baseURL if its not at start of url'](
      assert
    ) {
      createLocation({
        location: mockBrowserLocation('/foo/bar/baz'),
        baseURL: '/bar/',
      });

      assert.equal(location.getURL(), '/foo/bar/baz');
    }

    ['@test HistoryLocation.getURL() will not remove the baseURL when only a partial match'](
      assert
    ) {
      createLocation({
        location: mockBrowserLocation('/bars/baz'),
        baseURL: '/bar/',
      });

      assert.equal(location.getURL(), '/bars/baz');
    }

    ['@test HistoryLocation.getURL() includes location.search'](assert) {
      createLocation({
        location: mockBrowserLocation('/foo/bar?time=morphin'),
      });

      assert.equal(location.getURL(), '/foo/bar?time=morphin');
    }

    ['@test HistoryLocation.getURL() includes location.hash'](assert) {
      createLocation({
        location: mockBrowserLocation('/foo/bar#pink-power-ranger'),
      });

      assert.equal(location.getURL(), '/foo/bar#pink-power-ranger');
    }

    ['@test HistoryLocation.getURL() includes location.hash and location.search'](assert) {
      createLocation({
        location: mockBrowserLocation('/foo/bar?time=morphin#pink-power-ranger'),
      });

      assert.equal(location.getURL(), '/foo/bar?time=morphin#pink-power-ranger');
    }

    ['@test HistoryLocation.getURL() drops duplicate slashes'](assert) {
      let browserLocation = mockBrowserLocation('//admin//profile//');
      browserLocation.pathname = '//admin//profile//'; // mockBrowserLocation does not allow for `//`, so force it

      createLocation({ location: browserLocation });

      assert.equal(location.getURL(), '/admin/profile/');
    }

    ['@test HistoryLocation.getURL() collapses three or more consecutive slashes'](assert) {
      let browserLocation = mockBrowserLocation('/evil.com');
      browserLocation.pathname = '///evil.com';

      createLocation({ location: browserLocation });

      assert.equal(location.getURL(), '/evil.com');

      browserLocation.pathname = '////evil.com/a///b';

      assert.equal(location.getURL(), '/evil.com/a/b');
    }

    ['@test HistoryLocation.getURL() treats regex metacharacters in rootURL and baseURL literally'](
      assert
    ) {
      createLocation({
        location: mockBrowserLocation('/axc/secret'),
        rootURL: '/a.c/',
        baseURL: '/a.c/',
      });

      assert.equal(location.getURL(), '/axc/secret');
    }

    ['@test Existing state is preserved on init'](assert) {
      let existingState = {
        path: '/route/path',
        uuid: 'abcd',
      };

      FakeHistory.state = existingState;

      createLocation({
        location: mockBrowserLocation('/route/path'),
      });
      location.initState();
      assert.deepEqual(location.history.state, existingState);
    }
  }
);
