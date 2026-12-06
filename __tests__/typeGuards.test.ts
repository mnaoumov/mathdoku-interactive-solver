import {
  describe,
  expect,
  it
} from 'vitest';

import {
  assertInstanceOf,
  assertNonNullable,
  ensureInstanceOf,
  ensureInstancesOf,
  ensureNonNullable
} from '../src/typeGuards.ts';

class Base {
  public readonly id = 0;
}

class Derived extends Base {}

function asOptional<T>(value: T): T | undefined {
  return value;
}

describe('assertNonNullable', () => {
  it('passes for non-null values', () => {
    expect(() => {
      assertNonNullable(asOptional(42));
    }).not.toThrow();
    expect(() => {
      assertNonNullable(asOptional('hello'));
    }).not.toThrow();
    expect(() => {
      assertNonNullable(asOptional(0));
    }).not.toThrow();
    expect(() => {
      assertNonNullable(asOptional(''));
    }).not.toThrow();
    expect(() => {
      assertNonNullable(asOptional(false));
    }).not.toThrow();
  });

  it('throws for null', () => {
    expect(() => {
      assertNonNullable(null);
    }).toThrow('Value is null');
  });

  it('throws for undefined', () => {
    expect(() => {
      assertNonNullable(undefined);
    }).toThrow('Value is undefined');
  });

  it('throws with custom string message', () => {
    expect(() => {
      assertNonNullable(null, 'custom message');
    }).toThrow('custom message');
  });

  it('throws with custom Error', () => {
    const error = new TypeError('type error');
    expect(() => {
      assertNonNullable(null, error);
    }).toThrow(error);
  });
});

describe('ensureNonNullable', () => {
  it('returns the value for non-null inputs', () => {
    expect(ensureNonNullable(asOptional(42))).toBe(42);
    expect(ensureNonNullable(asOptional('hello'))).toBe('hello');
    expect(ensureNonNullable(asOptional(0))).toBe(0);
    expect(ensureNonNullable(asOptional(''))).toBe('');
    expect(ensureNonNullable(asOptional(false))).toBe(false);
  });

  it('throws for null', () => {
    expect(() => ensureNonNullable(null)).toThrow('Value is null');
  });

  it('throws for undefined', () => {
    expect(() => ensureNonNullable(undefined)).toThrow('Value is undefined');
  });

  it('throws with custom string message', () => {
    expect(() => ensureNonNullable(null, 'custom')).toThrow('custom');
  });
});

describe('assertInstanceOf', () => {
  it('passes for an instance', () => {
    expect(() => {
      assertInstanceOf(new Derived(), Base);
    }).not.toThrow();
  });

  it('throws for a value of another class', () => {
    expect(() => {
      assertInstanceOf(new Base(), Derived);
    }).toThrow('Value is not an instance of Derived');
  });

  it('throws with custom Error', () => {
    const error = new TypeError('type error');
    expect(() => {
      assertInstanceOf(null, Base, error);
    }).toThrow(error);
  });
});

describe('ensureInstanceOf', () => {
  it('returns the instance', () => {
    const value = new Derived();
    expect(ensureInstanceOf(value, Derived)).toBe(value);
  });

  it('throws with custom string message', () => {
    expect(() => ensureInstanceOf({}, Base, 'custom')).toThrow('custom');
  });
});

describe('ensureInstancesOf', () => {
  it('returns the instances', () => {
    const values = [new Derived(), new Derived()];
    expect(ensureInstancesOf(values, Base)).toEqual(values);
  });

  it('throws when one value is not an instance', () => {
    expect(() => ensureInstancesOf([new Derived(), new Base()], Derived)).toThrow('Value is not an instance of Derived');
  });
});
