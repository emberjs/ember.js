import { Ability } from 'ember-can';

export default class PostAbility extends Ability {
  canCreate = false;

  get canEdit() {
    return this.model.author === 'zoey';
  }
}
