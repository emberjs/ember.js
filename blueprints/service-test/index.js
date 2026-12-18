import { modulePrefixForProject } from '../-utils.js';

export default {
  description: 'Generates a service unit test.',

  shouldTransformTypeScript: true,

  fileMapTokens() {
    return {
      __root__() {
        return 'tests';
      },
      __testType__() {
        return 'unit';
      },
    };
  },

  locals(options) {
    return {
      modulePrefix: modulePrefixForProject(options.project),
      friendlyTestDescription: ['Unit', 'Service', options.entity.name].join(' | '),
    };
  },
};
