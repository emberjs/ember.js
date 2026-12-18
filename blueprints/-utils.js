import { EOL } from 'node:os';
import stringUtil from 'ember-cli-string-utils';
import SilentError from 'silent-error';

const { dasherize } = stringUtil;

export function generateComponentSignature(componentName) {
  let args = `  // The arguments accepted by the component${EOL}  Args: {};`;

  let blocks =
    `  // Any blocks yielded by the component${EOL}` +
    `  Blocks: {${EOL}` +
    `    default: []${EOL}` +
    `  };`;

  let element =
    `  // The element to which \`...attributes\` is applied in the component template${EOL}` +
    `  Element: null;`;

  return (
    `export interface ${componentName}Signature {${EOL}` +
    `${args}${EOL}` +
    `${blocks}${EOL}` +
    `${element}${EOL}` +
    `}${EOL}`
  );
}

export function modulePrefixForProject(project) {
  return dasherize(project.config().modulePrefix);
}

export function getPathOption(options) {
  if (options.path || options.path === '') {
    return options.path;
  }

  return 'components';
}

export function normalizeEntityName(entityName) {
  if (!entityName) {
    throw new SilentError(
      'The `ember generate <entity-name>` command requires an entity name to be specified. ' +
        'For more details, use `ember help`.'
    );
  }

  let trailingSlash = /(\/$|\\$)/;

  if (trailingSlash.test(entityName)) {
    throw new SilentError(
      `You specified "${entityName}", but you can't use a trailing slash as an entity name with generators. ` +
        `Please re-run the command with "${entityName.replace(trailingSlash, '')}".`
    );
  }

  return entityName;
}
