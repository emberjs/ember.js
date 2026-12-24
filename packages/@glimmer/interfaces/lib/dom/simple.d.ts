export type {
  AttrNamespace,
  ElementNamespace,
  InsertPosition,
  Namespace,
  NodeType,
  SerializableElement,
  SerializableNode,
  SimpleAttr,
  SimpleComment,
  SimpleDocument,
  SimpleDocumentFragment,
  SimpleElement,
  SimpleNode,
  SimpleText,
} from '@simple-dom/interface';

declare const TRUSTED_HTML: unique symbol;

/**
 * A `TrustedHTML` from the browser's Trusted Types API, which the DOM types of TypeScript
 * do not declare (not Ember's `TrustedHTML` from `trustHTML()`). Glimmer does not make one;
 * it passes it on to the DOM.
 */
export interface PlatformTrustedHTML {
  readonly [TRUSTED_HTML]: true;
  toString(): string;
}
