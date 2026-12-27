import '@glimmer/validator';

import { module, test } from './-utils';

module('@glimmer/validator: duplicate copies', () => {
  test('it throws when a second copy is loaded', async (assert) => {
    await assert.rejects(
      // @ts-expect-error the query makes this a second copy of the module
      import('../index.ts?second-copy'),
      /The `@glimmer\/validator` library has been included twice in this application/u
    );
  });
});
