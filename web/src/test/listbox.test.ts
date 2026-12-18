import { describe, expect, it } from 'vitest';
import { stepActive } from '../lib/listbox';

describe('stepActive', () => {
  it('starts at the first or last option and wraps both ways', () => {
    expect(stepActive(-1, 1, 3)).toBe(0);
    expect(stepActive(-1, -1, 3)).toBe(2);
    expect(stepActive(2, 1, 3)).toBe(0);
    expect(stepActive(0, -1, 3)).toBe(2);
    expect(stepActive(1, 1, 3)).toBe(2);
  });

  it('picks nothing when there are no options', () => {
    expect(stepActive(-1, 1, 0)).toBe(-1);
    expect(stepActive(4, -1, 0)).toBe(-1);
  });
});
