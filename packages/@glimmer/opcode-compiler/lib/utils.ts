import type { NamedBlocks, Nullable, SerializedInlineBlock, WireFormat } from '@glimmer/interfaces';
import { unwrap } from '@glimmer/debug-util/lib/platform-utils';
import { assign } from '@glimmer/util/lib/object-utils';
import { dict } from '@glimmer/util/lib/collections';
import { enumerate } from '@glimmer/util/lib/array-utils';

interface NamedBlocksDict {
  [key: string]: Nullable<WireFormat.SerializedInlineBlock>;
}

export class NamedBlocksImpl implements NamedBlocks {
  public names: string[];

  constructor(private blocks: Nullable<NamedBlocksDict>) {
    this.names = blocks ? Object.keys(blocks) : [];
  }

  get(name: string): Nullable<SerializedInlineBlock> {
    let { blocks } = this;
    if (blocks === null || !Object.prototype.hasOwnProperty.call(blocks, name)) {
      return null;
    }

    return blocks[name] || null;
  }

  has(name: string): boolean {
    let { blocks } = this;
    return blocks !== null && Object.prototype.hasOwnProperty.call(blocks, name);
  }

  with(name: string, block: Nullable<SerializedInlineBlock>): NamedBlocks {
    let { blocks } = this;
    let out: NamedBlocksDict = blocks ? assign(dict(), blocks) : dict();
    out[name] = block;
    return new NamedBlocksImpl(out);
  }

  get hasAny(): boolean {
    return this.blocks !== null;
  }
}

export const EMPTY_BLOCKS = new NamedBlocksImpl(null);

export function namedBlocks(blocks: WireFormat.Core.Blocks): NamedBlocks {
  if (blocks === null) {
    return EMPTY_BLOCKS;
  }

  let out: NamedBlocksDict = dict();

  let [keys, values] = blocks;

  for (const [i, key] of enumerate(keys)) {
    out[key] = unwrap(values[i]);
  }

  return new NamedBlocksImpl(out);
}
