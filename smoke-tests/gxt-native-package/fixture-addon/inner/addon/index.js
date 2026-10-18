import { dependencySatisfies } from '@embroider/macros';
import pRetry from 'p-retry';

// This addon does not list `ember-source`: the macro answers false for a
// package that the package of the asking file does not list.
export const emberSourceUnlisted = dependencySatisfies('ember-source', '*');

// Fails once and succeeds on the second attempt. p-retry is an ES module
// package; it schedules the second attempt with `retry`, its CommonJS
// dependency.
export function attempt() {
  let attempts = 0;
  return pRetry(
    () => {
      attempts++;
      if (attempts < 2) throw new Error('the first attempt fails');
      return `done on attempt ${attempts}`;
    },
    { retries: 2, minTimeout: 1, factor: 1 }
  );
}
