import { Ability } from 'ember-can';

export interface Post {
  title: string;
  author: string;
}

export default class PostAbility extends Ability {
  declare model?: Post;

  canCreate = false;

  get canEdit(): boolean {
    return this.model?.author === 'zoey';
  }
}
