/**
 * Whether the tests render with a GXT backend, compat or native (in both, the
 * test helpers are built with `__GXT_MODE__` true). For the few tests that
 * pin the order in which the Glimmer VM runs a render, which GXT does not
 * share.
 */
export const GXT_RENDERING: boolean = __GXT_MODE__;
