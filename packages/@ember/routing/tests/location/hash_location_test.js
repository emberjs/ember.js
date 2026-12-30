import { destroy } from '@ember/destroyable';
import HashLocation from '@ember/routing/hash-location';
import { settled } from '@ember/test-helpers';
import { moduleFor, AbstractTestCase, buildOwner } from 'internal-test-helpers';

let owner, location;

function createLocation(browserLocation, assert) {
  owner = buildOwner();
  owner.register('location:hash', HashLocation);
  location = owner.lookup('location:hash');

  location.location = browserLocation ?? {
    href: 'http://test.com/',
    pathname: '/',
    hash: '',
    search: '',
    replace() {
      assert.ok(false, 'location.replace should not be called during testing');
    },
  };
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

function triggerHashchange() {
  window.dispatchEvent(new Event('hashchange', { bubbles: true, cancelable: false }));
}

moduleFor(
  'HashLocation',
  class extends AbstractTestCase {
    async teardown() {
      if (owner) {
        destroy(owner);
        await settled();
      }
      owner = location = null;
    }

    ['@test HashLocation.getURL() returns the current url'](assert) {
      createLocation(mockBrowserLocation('/#/foo/bar'), assert);

      assert.equal(location.getURL(), '/foo/bar');
    }

    ['@test HashLocation.getURL() includes extra hashes'](assert) {
      createLocation(mockBrowserLocation('/#/foo#bar#car'), assert);

      assert.equal(location.getURL(), '/foo#bar#car');
    }

    ['@test HashLocation.getURL() assumes location.hash without #/ prefix is not a route path'](
      assert
    ) {
      createLocation(mockBrowserLocation('/#foo#bar'), assert);

      assert.equal(location.getURL(), '/#foo#bar');
    }

    ['@test HashLocation.getURL() returns a normal forward slash when there is no location.hash'](
      assert
    ) {
      createLocation(mockBrowserLocation('/'), assert);

      assert.equal(location.getURL(), '/');
    }

    ['@test HashLocation.getURL() collapses leading multiple slashes'](assert) {
      createLocation(mockBrowserLocation('/#//evil.com/phish'), assert);
      assert.equal(location.getURL(), '/evil.com/phish');

      createLocation(mockBrowserLocation('/#///evil.com/phish'), assert);
      assert.equal(location.getURL(), '/evil.com/phish');

      createLocation(mockBrowserLocation('/#////'), assert);
      assert.equal(location.getURL(), '/');

      createLocation(mockBrowserLocation('/#/redirect?url=https://example.com'), assert);
      assert.equal(location.getURL(), '/redirect?url=https://example.com');
    }

    ['@test HashLocation.setURL() correctly sets the url'](assert) {
      createLocation(undefined, assert);

      location.setURL('/bar');

      assert.equal(location.location.hash, '/bar');
      assert.equal(location.lastSetURL, '/bar');
    }

    ['@test HashLocation.replaceURL() correctly replaces to the path with a page reload'](assert) {
      assert.expect(2);

      createLocation(
        {
          replace(path) {
            assert.equal(path, '#/foo');
          },
        },
        assert
      );

      location.replaceURL('/foo');

      assert.equal(location.lastSetURL, '/foo');
    }

    ['@test HashLocation.onUpdateURL callback executes as expected'](assert) {
      assert.expect(1);

      createLocation(mockBrowserLocation('/#/foo/bar'), assert);

      let callback = function (param) {
        assert.equal(param, '/foo/bar', 'path is passed as param');
      };

      location.onUpdateURL(callback);

      triggerHashchange();
    }

    ["@test HashLocation.onUpdateURL doesn't execute callback if lastSetURL === path"](assert) {
      assert.expect(0);

      createLocation({ hash: '#/foo/bar' }, assert);
      location.lastSetURL = '/foo/bar';

      let callback = function () {
        assert.ok(false, 'callback should not be called');
      };

      location.onUpdateURL(callback);

      triggerHashchange();
    }

    ['@test HashLocation.formatURL() prepends a # to the provided string'](assert) {
      createLocation(undefined, assert);

      assert.equal(location.formatURL('/foo#bar'), '#/foo#bar');
    }

    async ['@test destroying the owner cleans up the hashchange event listener'](assert) {
      createLocation(undefined, assert);

      location.onUpdateURL(() => assert.step('callback'));

      triggerHashchange();

      destroy(owner);
      await settled();
      owner = location = null;

      triggerHashchange();

      assert.verifySteps(['callback']);
    }
  }
);
