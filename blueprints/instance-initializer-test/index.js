import fs from 'node:fs';
import path from 'node:path';

import { modulePrefixForProject } from '../-utils.js';

export default {
  description: 'Generates an instance initializer unit test.',

  shouldTransformTypeScript: true,

  fileMapTokens: function () {
    return {
      __root__() {
        return 'tests';
      },
      __testType__() {
        return 'unit';
      },
    };
  },
  locals: function (options) {
    return {
      friendlyTestName: ['Unit', 'Instance Initializer', options.entity.name].join(' | '),
      modulePrefix: modulePrefixForProject(options.project),
      destroyAppExists: fs.existsSync(
        path.join(this.project.root, '/tests/helpers/destroy-app.js')
      ),
    };
  },
};
