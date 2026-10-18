import Engine from '@ember/engine';
import application from './chat-application.gjs';

export default class ChatEngine extends Engine {
  modules = {
    './templates/application.gjs': application,
  };
}
