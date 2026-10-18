// gxt NATIVE layer (EMBER_RENDER_BACKEND=gxt-native) — shared failure helper.
//
// documentedDrop(): a legacy surface that the native build deliberately does
// not support. Not a TODO.

export function documentedDrop(what: string, instead: string): never {
  throw new Error(
    `${what} is not supported by the gxt-native build (documented legacy drop). ${instead}`
  );
}

/**
 * The static method of a class that stands in for a component the native build
 * drops (stubs/input.ts, stubs/textarea.ts); it throws the drop message. The
 * class's constructor calls it, which covers a class in a strict template's
 * scope. A lookup by name calls it first (`throwIfDroppedComponent`): the class
 * has no component manager, and resolving it by name would otherwise throw
 * Glimmer's missing-manager error instead.
 */
export const DROPPED_COMPONENT: unique symbol = Symbol('dropped component');

export function throwIfDroppedComponent(definition: unknown): void {
  const drop = (definition as { [DROPPED_COMPONENT]?: unknown } | null | undefined)?.[
    DROPPED_COMPONENT
  ];
  if (typeof drop === 'function') drop();
}
