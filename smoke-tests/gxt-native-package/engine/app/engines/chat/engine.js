import Engine from '@ember/engine';

export default class ChatEngine extends Engine {
  // Everything the engine looks up by name, as `modules` in app/app.js is for
  // the app. The names are relative to this directory: `{{mount}}` renders the
  // engine's `template:application`, which is ./templates/application.gjs.
  modules = {
    ...import.meta.glob('./templates/*.{gjs,gts}', { eager: true }),
  };
}
