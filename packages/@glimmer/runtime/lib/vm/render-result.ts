import type {
  AppendingBlock,
  Environment,
  RenderResult,
  SimpleNode,
  SimpleParentNode,
  UpdatingOpcode,
} from '@glimmer/interfaces';
import { unreachable } from '@glimmer/debug-util/lib/platform-utils';
import { associateDestroyableChild, registerDestructor } from '@glimmer/destroyable';
import { DESTROYABLE_META_KEY } from '@glimmer/util/lib/destroyable-key';

import { clear } from '../bounds';
import { UpdatingVM } from './update';

export default class RenderResultImpl implements RenderResult {
  [DESTROYABLE_META_KEY]: object | undefined;

  constructor(
    public env: Environment,
    private updating: UpdatingOpcode[],
    private bounds: AppendingBlock,
    readonly lifetime: object
  ) {
    associateDestroyableChild(this, lifetime);
    registerDestructor(this, () => clear(this.bounds));
  }

  rerender({ alwaysRevalidate = false } = { alwaysRevalidate: false }) {
    let { env, updating } = this;
    let vm = new UpdatingVM(env, { alwaysRevalidate });
    vm.execute(updating, this);
  }

  parentElement(): SimpleParentNode {
    return this.bounds.parentElement();
  }

  firstNode(): SimpleNode {
    return this.bounds.firstNode();
  }

  lastNode(): SimpleNode {
    return this.bounds.lastNode();
  }

  handleException() {
    unreachable(`this should never happen`);
  }
}
