import { trackedArray, trackedObject, trackedWeakSet, trackedSet, trackedMap, trackedWeakMap } from '@ember/reactive/collections';
import { expectTypeOf } from 'expect-type';


// ------- trackedArray -------
expectTypeOf(trackedArray()).toEqualTypeOf<unknown[]>();
expectTypeOf(trackedArray([1, 3])).toEqualTypeOf<number[]>();
declare const readonlyNumbers: readonly number[];
expectTypeOf(trackedArray(readonlyNumbers)).toEqualTypeOf<number[]>();

// ------- trackedObject -------
expectTypeOf(trackedObject()).toEqualTypeOf<object>();
expectTypeOf(trackedObject({ foo: 2 } as const)).toEqualTypeOf<{ readonly foo: 2 }>();

// ------- trackedWeakSet -------
expectTypeOf(trackedWeakSet<object>()).toEqualTypeOf<WeakSet<object>>();
expectTypeOf(trackedWeakSet([{ foo: 2 } as const])).toEqualTypeOf<WeakSet<{ readonly foo: 2 }>>();
declare const readonlyObjects: readonly { foo: number }[];
expectTypeOf(trackedWeakSet(readonlyObjects)).toEqualTypeOf<WeakSet<{ foo: number }>>();

// ------- trackedSet -------
expectTypeOf(trackedSet<number>()).toEqualTypeOf<Set<number>>();
expectTypeOf(trackedSet(new Set([1, 2, 3]))).toEqualTypeOf<Set<number>>()
expectTypeOf(trackedSet(readonlyNumbers)).toEqualTypeOf<Set<number>>();


// ------- trackedMap -------
expectTypeOf(trackedMap<string, number>()).toEqualTypeOf<Map<string, number>>();
expectTypeOf(trackedMap(new Map([['foo', 2]]))).toEqualTypeOf<Map<string, number>>();
declare const readonlyEntries: readonly (readonly [string, number])[];
expectTypeOf(trackedMap(readonlyEntries)).toEqualTypeOf<Map<string, number>>();

// ------- trackedWeakMap -------
expectTypeOf(trackedWeakMap<object, string>()).toEqualTypeOf<WeakMap<object, string>>();
expectTypeOf(trackedWeakMap([[{ greet: 'hi'}, 2], [{greet: 'hello'}, 3]])).toEqualTypeOf<WeakMap<{ greet: string}, number>>();
declare const readonlyWeakEntries: readonly (readonly [{ greet: string }, number])[];
expectTypeOf(trackedWeakMap(readonlyWeakEntries)).toEqualTypeOf<WeakMap<{ greet: string }, number>>();
