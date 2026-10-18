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

  edit = (event) => {
    this.changeset.name = event.target.value;
  };

  save = () => {
    this.changeset.save();
  };

  discard = () => {
    this.changeset.rollback();
  };

  <template>
    <section data-test-changeset>
      <input data-test-name value={{this.changeset.name}} {{on 'input' this.edit}} />
      <p data-test-draft>{{this.changeset.name}}</p>
      <p data-test-saved>{{this.profile.name}}</p>
      <p data-test-dirty>{{if this.changeset.isDirty 'dirty' 'pristine'}}</p>
      <button type='button' data-test-save {{on 'click' this.save}}>Save</button>
      <button type='button' data-test-discard {{on 'click' this.discard}}>Discard</button>
    </section>
  </template>
}

<template><ProfileForm /></template>
