import { describe, expect, it } from 'vitest';
import { describeError } from './errors';

describe('describeError', () => {
  it('formats Error objects as name and message', () => {
    expect(describeError(new TypeError('bad input'))).toBe('TypeError: bad input');
  });

  it('passes strings through unchanged', () => {
    expect(describeError('network down')).toBe('network down');
  });

  it('serialises plain objects', () => {
    expect(describeError({ code: 42 })).toBe('{"code":42}');
  });

  it('never throws, even for values JSON cannot encode', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(describeError(cyclic)).toBe('Unknown error');
    expect(describeError(undefined)).toBe('Unknown error');
  });
});
