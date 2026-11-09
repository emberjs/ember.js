import {
  array,
  type Context,
  createContext,
  type ArrayHelper,
  concat,
  type ConcatHelper,
  fn,
  type FnHelper,
  get,
  type GetHelper,
  hash,
  type HashHelper,
  setHelperManager,
  uniqueId,
  type UniqueIdHelper,
} from '@ember/helper';
import { expectTypeOf } from 'expect-type';

expectTypeOf(array).toEqualTypeOf<ArrayHelper>();
expectTypeOf(concat).toEqualTypeOf<ConcatHelper>();
expectTypeOf(fn).toEqualTypeOf<FnHelper>();
expectTypeOf(get).toEqualTypeOf<GetHelper>();
expectTypeOf(hash).toEqualTypeOf<HashHelper>();
expectTypeOf(uniqueId).toEqualTypeOf<UniqueIdHelper>();

type HelperManager = ReturnType<Parameters<typeof setHelperManager>[0]>;
expectTypeOf<HelperManager['capabilities']>().not.toBeAny();
expectTypeOf<Parameters<HelperManager['createHelper']>[1]>().not.toBeAny();

class Theme {
  color = 'dark';
}
const theme = createContext<Theme>();
expectTypeOf(theme).toEqualTypeOf<Context<Theme>>();
expectTypeOf(theme.value).toEqualTypeOf<Theme>();

const withDefault = createContext(new Theme());
expectTypeOf(withDefault).toEqualTypeOf<Context<Theme>>();

const locale = createContext<string | undefined>(undefined);
expectTypeOf(locale.value).toEqualTypeOf<string | undefined>();

// @ts-expect-error the default value must be a `T`
createContext<Theme>('dark');

// @ts-expect-error value is read-only
theme.value = new Theme();
