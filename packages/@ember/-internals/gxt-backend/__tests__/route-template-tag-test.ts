/**
 * A route below the application whose template is a `<template>` compiled at
 * build time, rendered by the compat outlets (GXT_MODE).
 *
 * gxt compiles such a template to a function that returns its `this`, which
 * holds what the template rendered. The `this` of a route template is made
 * from the route's controller, so it holds more than that: the controller
 * keeps its model under a symbol of its own, and its class may define any
 * property. The route renders its template, whatever its controller holds.
 *
 * The test page loads this file only in GXT builds (`virtual:gxt-tests`).
 */
import { moduleFor, ApplicationTestCase, defineSimpleModifier } from 'internal-test-helpers';
import Controller from '@ember/controller';
import Route from '@ember/routing/route';
// @ts-expect-error -- a `.gts` module has no type declarations; its exports are gxt template functions
import { Application, Names, Title, listTemplate } from './route-template-tag-templates.gts';

moduleFor(
  'GXT compat: a route template compiled from a <template>',
  class extends ApplicationTestCase {
    constructor(assert: QUnit['assert']) {
      super(assert);

      this.router.map(function (this: any) {
        this.route('items');
        this.route('names');
        this.route('titled');
      });
      this.add('template:application', Application);
    }

    async ['@test a route whose model is a list renders its template once, and each row once'](
      assert: QUnit['assert']
    ) {
      let log: string[] = [];

      this.add(
        'route:items',
        class extends Route {
          model() {
            return [{ name: 'a' }, { name: 'b' }];
          }
        }
      );
      this.add(
        'template:items',
        listTemplate(
          (count: number) => {
            log.push(`rendered ${count}`);
            return `${count} rows`;
          },
          (model: { name: string }[]) => model.map((item) => ({ ...item })),
          defineSimpleModifier((_element: Element, [name]: [string]) => {
            log.push(`inserted ${name}`);
          })
        )
      );

      await this.visit('/items');

      let main = this.element!.querySelector('main')!;
      assert.strictEqual(main.querySelector('p')?.textContent, '2 rows');
      assert.deepEqual(
        Array.from(main.querySelectorAll('ul > li'), (row) => row.textContent),
        ['a', 'b'],
        'the rows are in the outlet of the application template'
      );
      assert.deepEqual(
        log.filter((entry) => entry.startsWith('rendered')),
        ['rendered 2'],
        'the template rendered once'
      );
      assert.deepEqual(
        log.filter((entry) => entry.startsWith('inserted')),
        ['inserted a', 'inserted b'],
        'each row was inserted once'
      );
    }

    async ['@test a route whose model is a list of strings renders its template, not the list'](
      assert: QUnit['assert']
    ) {
      this.add(
        'route:names',
        class extends Route {
          model() {
            return ['a', 'b'];
          }
        }
      );
      this.add('template:names', Names);

      await this.visit('/names');

      let main = this.element!.querySelector('main')!;
      assert.deepEqual(
        Array.from(main.querySelectorAll('b'), (name) => name.textContent),
        ['a', 'b']
      );
      assert.strictEqual(main.textContent, 'ab');
    }

    async ['@test a route whose controller has a `nodes` property renders its template, not the property'](
      assert: QUnit['assert']
    ) {
      this.add(
        'route:titled',
        class extends Route {
          model() {
            return { title: 'Title' };
          }
        }
      );
      this.add(
        'controller:titled',
        class extends Controller {
          nodes = ['x', 'y'];
        }
      );
      this.add('template:titled', Title);

      await this.visit('/titled');

      let main = this.element!.querySelector('main')!;
      assert.strictEqual(main.textContent, 'Title');
      assert.strictEqual(main.querySelectorAll('h1').length, 1);
    }
  }
);
