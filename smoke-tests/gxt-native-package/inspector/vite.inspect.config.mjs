// @ts-check
import { mergeConfig } from 'vite';
import config from './vite.config.mjs';

// The app's build, with the names of its classes and functions kept in the
// minified code: Ember Inspector then names the components of a production
// build as the app's files name them.
const keepNames = { function: true, class: true };

export default mergeConfig(config, {
  build: {
    rolldownOptions: {
      output: { minify: { mangle: { keepNames }, compress: { keepNames } } },
    },
  },
});
