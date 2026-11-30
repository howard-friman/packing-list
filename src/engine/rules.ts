/**
 * A tiny boolean expression language over tags, used in `when:` and `askIf:`.
 *
 *   surfing & cold          both tags present
 *   sunny | beach           either tag present
 *   tent & !hut             tent present, hut absent
 *   (surfing | swimming) & cold
 *   always                  always true (same as leaving `when` out)
 *
 * Precedence: `!` binds tightest, then `&`, then `|`.
 */

export type Rule =
  | { kind: 'always' }
  | { kind: 'tag'; tag: string }
  | { kind: 'not'; rule: Rule }
  | { kind: 'and'; rules: Rule[] }
  | { kind: 'or'; rules: Rule[] };

export const ALWAYS: Rule = { kind: 'always' };

type Token =
  | { t: 'id'; v: string; pos: number }
  | { t: '&' | '|' | '!' | '(' | ')'; pos: number };

export class RuleSyntaxError extends Error {}

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
    } else if (c === '&' || c === '|' || c === '!' || c === '(' || c === ')') {
      tokens.push({ t: c, pos: i });
      i++;
    } else if (/[a-z0-9]/i.test(c)) {
      const start = i;
      while (i < src.length && /[a-z0-9_-]/i.test(src[i])) i++;
      tokens.push({ t: 'id', v: src.slice(start, i), pos: start });
    } else {
      throw new RuleSyntaxError(`Unexpected character "${c}" at position ${i} in "${src}"`);
    }
  }
  return tokens;
}

export function parseRule(src: string | undefined | null): Rule {
  if (src === undefined || src === null || String(src).trim() === '') return ALWAYS;
  const text = String(src);
  const tokens = tokenize(text);
  let p = 0;

  const peek = () => tokens[p];
  const fail = (msg: string): never => {
    throw new RuleSyntaxError(`${msg} in "${text}"`);
  };

  function parseOr(): Rule {
    const rules = [parseAnd()];
    while (peek()?.t === '|') {
      p++;
      rules.push(parseAnd());
    }
    return rules.length === 1 ? rules[0] : { kind: 'or', rules };
  }

  function parseAnd(): Rule {
    const rules = [parseUnary()];
    while (peek()?.t === '&') {
      p++;
      rules.push(parseUnary());
    }
    return rules.length === 1 ? rules[0] : { kind: 'and', rules };
  }

  function parseUnary(): Rule {
    const tok = peek();
    if (!tok) return fail('Unexpected end of expression');
    if (tok.t === '!') {
      p++;
      return { kind: 'not', rule: parseUnary() };
    }
    if (tok.t === '(') {
      p++;
      const inner = parseOr();
      if (peek()?.t !== ')') fail('Missing closing ")"');
      p++;
      return inner;
    }
    if (tok.t === 'id') {
      p++;
      return tok.v === 'always' ? ALWAYS : { kind: 'tag', tag: tok.v };
    }
    return fail(`Unexpected "${tok.t}" at position ${tok.pos}`);
  }

  const rule = parseOr();
  if (p < tokens.length) fail(`Unexpected "${tokens[p].t === 'id' ? (tokens[p] as { v: string }).v : tokens[p].t}" at position ${tokens[p].pos}`);
  return rule;
}

export function evaluate(rule: Rule, tags: ReadonlySet<string>): boolean {
  switch (rule.kind) {
    case 'always':
      return true;
    case 'tag':
      return tags.has(rule.tag);
    case 'not':
      return !evaluate(rule.rule, tags);
    case 'and':
      return rule.rules.every((r) => evaluate(r, tags));
    case 'or':
      return rule.rules.some((r) => evaluate(r, tags));
  }
}

/** Every tag mentioned anywhere in a rule (used for validation). */
export function tagsInRule(rule: Rule, out: Set<string> = new Set()): Set<string> {
  switch (rule.kind) {
    case 'tag':
      out.add(rule.tag);
      break;
    case 'not':
      tagsInRule(rule.rule, out);
      break;
    case 'and':
    case 'or':
      rule.rules.forEach((r) => tagsInRule(r, out));
      break;
  }
  return out;
}

/**
 * The parts of a (true) rule that made it true, so the UI can say
 * "why is this on my list?". Returns positive tags and negated tags.
 */
export function justify(rule: Rule, tags: ReadonlySet<string>): { present: string[]; absent: string[] } {
  const present: string[] = [];
  const absent: string[] = [];
  const walk = (r: Rule) => {
    switch (r.kind) {
      case 'tag':
        present.push(r.tag);
        break;
      case 'not':
        tagsInRule(r.rule).forEach((t) => absent.push(t));
        break;
      case 'and':
        r.rules.forEach(walk);
        break;
      case 'or': {
        const first = r.rules.find((x) => evaluate(x, tags));
        if (first) walk(first);
        break;
      }
    }
  };
  if (evaluate(rule, tags)) walk(rule);
  return { present, absent };
}
