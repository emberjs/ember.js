import semver from 'semver';

import { modulePrefixForProject } from '../-utils.js';

export default {
  description: 'Generates a helper integration test.',

  shouldTransformTypeScript: true,

  fileMapTokens: function () {
    return {
      __root__() {
        return 'tests';
      },
      __testType__() {
        return 'integration';
      },
    };
  },

  locals: function (options) {
    let friendlyTestName = ['Integration', 'Helper', options.entity.name].join(' | ');

    let hbsImportStatement = this._useNamedHbsImport()
      ? "import { hbs } from 'ember-cli-htmlbars';"
      : "import hbs from 'htmlbars-inline-precompile';";

    return {
      modulePrefix: modulePrefixForProject(options.project),
      friendlyTestName,
      hbsImportStatement,
    };
  },

  _useNamedHbsImport() {
    let htmlbarsAddon = this.project.addons.find((a) => a.name === 'ember-cli-htmlbars');

    if (htmlbarsAddon && semver.gte(htmlbarsAddon.pkg.version, '4.0.0-alpha.1')) {
      return true;
    }

    return false;
  },
};
