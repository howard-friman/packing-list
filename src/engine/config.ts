import YAML from 'yaml';
import { parseRule, tagsInRule, RuleSyntaxError, type Rule } from './rules';

/* ---------- Raw shape of the YAML file ---------- */

export interface RawQty {
  /** Fixed amount added on top. */
  base?: number;
  /** Amount per night away. */
  perNight?: number;
  /** Amount per day away (nights + 1). */
  perDay?: number;
  min?: number;
  max?: number;
}

export interface RawConfig {
  categories: { id: string; name: string; icon?: string }[];
  tags?: Record<string, { label?: string; implies?: string[] } | null>;
  questions: {
    id: string;
    prompt: string;
    hint?: string;
    type: 'single' | 'multi';
    askIf?: string;
    /** This question picks who's coming; its option tags are people. */
    people?: boolean;
    /** A tag, a list of tags, or "season-from-date". */
    default?: string | string[];
    options: { tag: string; label: string; nights?: number }[];
  }[];
  items: {
    name: string;
    category: string;
    when?: string;
    qty?: number | RawQty;
    optional?: boolean;
    /** Personal item: one per person coming. */
    each?: boolean;
    note?: string;
  }[];
  tasks?: { name: string; when?: string; note?: string }[];
  presets?: { name: string; answers: Record<string, string[] | string> }[];
}

/* ---------- Compiled shape used by the engine ---------- */

export interface Category {
  id: string;
  name: string;
  icon?: string;
}

export interface QuestionOption {
  tag: string;
  label: string;
  nights?: number;
}

export interface Question {
  id: string;
  prompt: string;
  hint?: string;
  type: 'single' | 'multi';
  askIf: Rule;
  people: boolean;
  default?: string | string[];
  options: QuestionOption[];
}

export interface Item {
  id: string;
  name: string;
  category: string;
  when: Rule;
  whenText: string;
  qty?: RawQty;
  optional: boolean;
  each: boolean;
  note?: string;
  isTask: boolean;
}

export interface Person {
  tag: string;
  name: string;
}

export interface Preset {
  name: string;
  answers: Record<string, string[]>;
}

export interface Config {
  categories: Category[];
  /** tag -> tags it directly implies */
  implies: Map<string, string[]>;
  labels: Map<string, string>;
  questions: Question[];
  items: Item[];
  /** Options of the `people: true` question, if there is one. */
  people: Person[];
  presets: Preset[];
}

export const TASK_CATEGORY = 'before-you-leave';

export class ConfigError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Config has ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  }
}

function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function humanise(tag: string): string {
  const s = tag.replace(/-/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Parse YAML text and compile it, throwing ConfigError listing every problem found. */
export function loadConfig(yamlText: string): Config {
  let raw: unknown;
  try {
    raw = YAML.parse(yamlText);
  } catch (e) {
    throw new ConfigError([`YAML syntax: ${(e as Error).message}`]);
  }
  return compileConfig(raw as RawConfig);
}

export function compileConfig(raw: RawConfig): Config {
  const problems: string[] = [];
  if (!raw || typeof raw !== 'object') throw new ConfigError(['Config is empty']);

  const categories: Category[] = (raw.categories ?? []).map((c) => ({ id: c.id, name: c.name, icon: c.icon }));
  const categoryIds = new Set(categories.map((c) => c.id));
  if (!categoryIds.has(TASK_CATEGORY)) {
    categories.push({ id: TASK_CATEGORY, name: 'Before you leave' });
    categoryIds.add(TASK_CATEGORY);
  }

  // Declared tags: everything under `tags:` plus every question option.
  const implies = new Map<string, string[]>();
  const labels = new Map<string, string>();
  for (const [tag, def] of Object.entries(raw.tags ?? {})) {
    implies.set(tag, def?.implies ?? []);
    if (def?.label) labels.set(tag, def.label);
  }
  for (const q of raw.questions ?? []) {
    for (const o of q.options ?? []) {
      if (!implies.has(o.tag)) implies.set(o.tag, []);
      if (!labels.has(o.tag)) labels.set(o.tag, o.label);
    }
  }
  for (const [tag, targets] of implies) {
    for (const t of targets) {
      if (!implies.has(t)) problems.push(`Tag "${tag}" implies unknown tag "${t}"`);
    }
  }
  const cycle = findCycle(implies);
  if (cycle) problems.push(`Tag implications loop: ${cycle.join(' → ')}`);

  const compile = (src: string | undefined, where: string): Rule => {
    try {
      const rule = parseRule(src);
      for (const t of tagsInRule(rule)) {
        if (!implies.has(t)) problems.push(`${where}: unknown tag "${t}"`);
      }
      return rule;
    } catch (e) {
      if (e instanceof RuleSyntaxError) problems.push(`${where}: ${e.message}`);
      else throw e;
      return parseRule(undefined);
    }
  };

  const questionIds = new Set<string>();
  const questions: Question[] = (raw.questions ?? []).map((q) => {
    if (questionIds.has(q.id)) problems.push(`Duplicate question id "${q.id}"`);
    questionIds.add(q.id);
    if (q.type !== 'single' && q.type !== 'multi') problems.push(`Question "${q.id}": type must be single or multi`);
    const optionTags = new Set((q.options ?? []).map((o) => o.tag));
    const defaults = q.default === undefined ? [] : Array.isArray(q.default) ? q.default : [q.default];
    for (const d of defaults) {
      if (d !== 'season-from-date' && !optionTags.has(d)) problems.push(`Question "${q.id}": default "${d}" is not one of its options`);
    }
    return {
      id: q.id,
      prompt: q.prompt,
      hint: q.hint,
      type: q.type,
      askIf: compile(q.askIf, `Question "${q.id}" askIf`),
      people: !!q.people,
      default: q.default,
      options: q.options ?? [],
    };
  });

  const seenIds = new Set<string>();
  const uniqueId = (base: string) => {
    let id = base;
    for (let n = 2; seenIds.has(id); n++) id = `${base}-${n}`;
    seenIds.add(id);
    return id;
  };

  const items: Item[] = [];
  for (const it of raw.items ?? []) {
    if (!it?.name) {
      problems.push('An item is missing a name');
      continue;
    }
    if (!categoryIds.has(it.category)) problems.push(`Item "${it.name}": unknown category "${it.category}"`);
    items.push({
      id: uniqueId(`${it.category}/${slug(it.name)}`),
      name: it.name,
      category: it.category,
      when: compile(it.when, `Item "${it.name}"`),
      whenText: it.when ?? 'always',
      qty: typeof it.qty === 'number' ? { base: it.qty } : it.qty,
      optional: !!it.optional,
      each: !!it.each,
      note: it.note,
      isTask: false,
    });
  }
  for (const t of raw.tasks ?? []) {
    items.push({
      id: uniqueId(`${TASK_CATEGORY}/${slug(t.name)}`),
      name: t.name,
      category: TASK_CATEGORY,
      when: compile(t.when, `Task "${t.name}"`),
      whenText: t.when ?? 'always',
      optional: false,
      each: false,
      note: t.note,
      isTask: true,
    });
  }

  const peopleQuestions = questions.filter((q) => q.people);
  if (peopleQuestions.length > 1) problems.push('Only one question can have `people: true`');
  if (peopleQuestions[0]?.askIf.kind !== undefined && peopleQuestions[0].askIf.kind !== 'always') {
    problems.push(`Question "${peopleQuestions[0].id}": the people question can't have askIf`);
  }
  const people: Person[] = (peopleQuestions[0]?.options ?? []).map((o) => ({ tag: o.tag, name: o.label }));

  const presets: Preset[] = (raw.presets ?? []).map((p) => {
    const answers: Record<string, string[]> = {};
    for (const [qid, value] of Object.entries(p.answers ?? {})) {
      const q = questions.find((x) => x.id === qid);
      const tags = Array.isArray(value) ? value : [value];
      if (!q) problems.push(`Preset "${p.name}": unknown question "${qid}"`);
      else for (const t of tags) if (!q.options.some((o) => o.tag === t)) problems.push(`Preset "${p.name}": "${t}" is not an option of "${qid}"`);
      answers[qid] = tags;
    }
    return { name: p.name, answers };
  });

  if (problems.length) throw new ConfigError(problems);
  return { categories, implies, labels, questions, items, people, presets };
}

function findCycle(graph: Map<string, string[]>): string[] | null {
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];
  const visit = (n: string): string[] | null => {
    if (state.get(n) === 'done') return null;
    if (state.get(n) === 'visiting') return [...stack.slice(stack.indexOf(n)), n];
    state.set(n, 'visiting');
    stack.push(n);
    for (const m of graph.get(n) ?? []) {
      const c = visit(m);
      if (c) return c;
    }
    stack.pop();
    state.set(n, 'done');
    return null;
  };
  for (const n of graph.keys()) {
    const c = visit(n);
    if (c) return c;
  }
  return null;
}
