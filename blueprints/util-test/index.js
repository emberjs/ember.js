import path from 'node:path';

import { modulePrefixForProject } from '../-utils.js';

export default {
  description: 'Generates a util unit test.',

  shouldTransformTypeScript: true,

  fileMapTokens() {
    return {
      __root__() {
        return 'tests';
      },
      __testType__() {
        return path.join('unit', 'utils');
      },
    };
  },

  locals: function (options) {
    return {
      friendlyTestName: ['Unit', 'Utility', options.entity.name].join(' | '),
      modulePrefix: modulePrefixForProject(options.project),
    };
  },
};
