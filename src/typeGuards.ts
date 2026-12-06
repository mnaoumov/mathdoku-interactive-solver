export type Constructor<T> = abstract new (...args: never[]) => T;

type NullableConstraint<T> = null extends T ? unknown : undefined extends T ? unknown : never;

export function assertInstanceOf<T>(value: unknown, constructor: Constructor<T>, errorOrMessage?: Error | string): asserts value is T {
  if (value instanceof constructor) {
    return;
  }

  errorOrMessage ??= `Value is not an instance of ${constructor.name}`;
  const error = typeof errorOrMessage === 'string' ? new Error(errorOrMessage) : errorOrMessage;
  throw error;
}

export function assertNonNullable<T extends NullableConstraint<T>>(value: T, errorOrMessage?: Error | string): asserts value is NonNullable<T> {
  if (value !== null && value !== undefined) {
    return;
  }

  errorOrMessage ??= value === null ? 'Value is null' : 'Value is undefined';
  const error = typeof errorOrMessage === 'string' ? new Error(errorOrMessage) : errorOrMessage;
  throw error;
}

export function ensureInstanceOf<T>(value: unknown, constructor: Constructor<T>, errorOrMessage?: Error | string): T {
  assertInstanceOf(value, constructor, errorOrMessage);
  return value;
}

export function ensureInstancesOf<T>(values: readonly unknown[], constructor: Constructor<T>): T[] {
  return values.map((value) => ensureInstanceOf(value, constructor));
}

export function ensureNonNullable<T extends NullableConstraint<T>>(value: T, errorOrMessage?: Error | string): NonNullable<T> {
  assertNonNullable(value, errorOrMessage);
  return value;
}
