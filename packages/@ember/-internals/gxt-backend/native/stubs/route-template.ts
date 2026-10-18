// gxt NATIVE layer — alias target for
// `@ember/-internals/routing/route-managers/classic/route-template`.
//
// Upstream's `RouteTemplate` is a Glimmer VM internal component: its manager
// renders a classic route template with the controller the classic wrapper
// passes as `self`. The classic route manager builds one per route template
// (`getInvokable`, read eagerly by each `OutletState`), but native renders a
// classic route from its template directly (native/root-outlet.ts looks it up
// once per bucket), so the invokable is never rendered and a plain record of
// what upstream's carries is enough.
export class RouteTemplate {
  constructor(
    readonly name: string,
    readonly template: unknown
  ) {}
}

export function makeRouteTemplate(name: string, template: unknown): RouteTemplate {
  return new RouteTemplate(name, template);
}
