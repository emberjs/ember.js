import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';
import { Changeset } from 'ember-changeset';

class Profile {
  @tracked name = 'Zoey';
}

export class ProfileForm extends Component {
  profile = new Profile();
  changeset = Changeset(this.profile);

  get draft(): string {
    return String(this.changeset.get('name'));
  }

  edit = (event: Event) => {
    this.changeset.set('name', (event.target as HTMLInputElement).value);
  };

  save = () => {
    void this.changeset.save();
  };

  discard = () => {
    this.changeset.rollback();
  };

  <template>
    <section data-test-changeset>
      <input data-test-name value={{this.draft}} {{on 'input' this.edit}} />
      <p data-test-draft>{{this.draft}}</p>
      <p data-test-saved>{{this.profile.name}}</p>
      <p data-test-dirty>{{if this.changeset.isDirty 'dirty' 'pristine'}}</p>
      <button type='button' data-test-save {{on 'click' this.save}}>Save</button>
      <button type='button' data-test-discard {{on 'click' this.discard}}>Discard</button>
    </section>
  </template>
}

<template><ProfileForm /></template>
