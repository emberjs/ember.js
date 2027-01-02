// ESLint parses the app's .js files with Babel (@babel/eslint-parser) and
// takes Babel's options from this file. The build does not read it: its
// Babel options are in vite.config.mjs.
export default {
  plugins: [
    ['module:decorator-transforms', { runtime: { import: 'decorator-transforms/runtime' } }],
  ],
};
