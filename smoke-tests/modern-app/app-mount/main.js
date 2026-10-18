// Boot entry of the mount app (see app.js).
import App from './app.js';
import config from './config/environment.js';

App.create(config.APP);
