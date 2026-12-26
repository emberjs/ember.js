// The mount app: one route whose template mounts a routeless engine with
// `{{mount}}`. On the gxt-native build the compiled template imports the
// keyword's module (`@ember/-internals/gxt-backend/native/mount`); the strict,
// loose and lists apps never write the keyword and must not ship that module.
// boot-check.mjs (`--flavor mount`) checks that the engine renders its
// application template with the model, and follows the model.
import Application from 'ember-strict-application-resolver';
import ChatEngine from './engines/chat.js';

export default class App extends Application {
  modules = {
    ...import.meta.glob('./router.js', { eager: true }),
    ...import.meta.glob('./templates/*.gjs', { eager: true }),
    './engines/chat.js': ChatEngine,
  };
}
