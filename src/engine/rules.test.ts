import { describe, expect, it } from 'vitest';
import { evaluate, justify, parseRule, RuleSyntaxError } from './rules';

const tags = (...t: string[]) => new Set(t);

describe('rules', () => {
  it('treats an empty rule as always true', () => {
    expect(evaluate(parseRule(undefined), tags())).toBe(true);
    expect(evaluate(parseRule('always'), tags())).toBe(true);
  });

  it('handles and / or / not with precedence', () => {
    const r = parseRule('surfing & cold | beach');
    expect(evaluate(r, tags('surfing', 'cold'))).toBe(true);
    expect(evaluate(r, tags('beach'))).toBe(true);
    expect(evaluate(r, tags('surfing'))).toBe(false);
    expect(evaluate(parseRule('tent & !hut'), tags('tent'))).toBe(true);
    expect(evaluate(parseRule('tent & !hut'), tags('tent', 'hut'))).toBe(false);
    expect(evaluate(parseRule('(a | b) & c'), tags('b', 'c'))).toBe(true);
    expect(evaluate(parseRule('(a | b) & c'), tags('b'))).toBe(false);
  });

  it('reports syntax errors', () => {
    expect(() => parseRule('a &')).toThrow(RuleSyntaxError);
    expect(() => parseRule('(a | b')).toThrow(RuleSyntaxError);
    expect(() => parseRule('a b')).toThrow(RuleSyntaxError);
    expect(() => parseRule('a + b')).toThrow(RuleSyntaxError);
  });

  it('justifies using the branch that matched', () => {
    expect(justify(parseRule('sunny | beach'), tags('beach'))).toEqual({ present: ['beach'], absent: [] });
    expect(justify(parseRule('surfing & !hotel'), tags('surfing'))).toEqual({ present: ['surfing'], absent: ['hotel'] });
  });
});
