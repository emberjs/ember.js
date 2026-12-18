import normalizeEntityName from 'ember-cli-normalize-entity-name';

export default {
  description: 'Generates a helper function.',

  shouldTransformTypeScript: true,

  normalizeEntityName: function (entityName) {
    return normalizeEntityName(
      entityName.replace(/\.js$/, '') //Prevent generation of ".js.js" files
    );
  },
};
