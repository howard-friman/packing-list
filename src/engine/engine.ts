import { evaluate, justify } from './rules';
import { humanise, type Config, type Item, type Question, type RawQty } from './config';

/** Question id -> selected option tags. */
export type Answers = Record<string, string[]>;

export interface ListEntry {
  item: Item;
  qty?: number;
  /** Human-readable reasons, e.g. ["Surfing", "Cold (from Winter)"]. */
  reasons: string[];
}

export interface TripResult {
  /** Questions to show, in order (hidden ones have their answers ignored). */
  visibleQuestions: Question[];
  /** Every active tag, mapped to the tag that implied it (null = picked directly). */
  tags: Map<string, string | null>;
  nights: number;
  items: ListEntry[];
  optional: ListEntry[];
  tasks: ListEntry[];
}

/** Expand a set of picked tags through the implication graph, remembering where each came from. */
export function closeTags(config: Config, picked: Iterable<string>): Map<string, string | null> {
  const via = new Map<string, string | null>();
  const queue: string[] = [];
  for (const t of picked) {
    if (!via.has(t)) {
      via.set(t, null);
      queue.push(t);
    }
  }
  while (queue.length) {
    const t = queue.shift()!;
    for (const next of config.implies.get(t) ?? []) {
      if (!via.has(next)) {
        via.set(next, t);
        queue.push(next);
      }
    }
  }
  return via;
}

export function tagLabel(config: Config, tag: string): string {
  return config.labels.get(tag) ?? humanise(tag);
}

/** "Cold (from Winter)" — names a tag and, if implied, the choice it came from. */
function describeTag(config: Config, tag: string, via: Map<string, string | null>): string {
  let root = tag;
  for (let guard = 0; via.get(root) && guard < 50; guard++) root = via.get(root)!;
  const label = tagLabel(config, tag);
  return root === tag ? label : `${label} (from ${tagLabel(config, root)})`;
}

export function computeQty(qty: RawQty | undefined, nights: number): number | undefined {
  if (!qty) return undefined;
  let n = (qty.base ?? 0) + (qty.perNight ?? 0) * nights + (qty.perDay ?? 0) * (nights + 1);
  if (qty.min !== undefined) n = Math.max(n, qty.min);
  if (qty.max !== undefined) n = Math.min(n, qty.max);
  return Math.max(0, Math.ceil(n));
}

function matchingIds(config: Config, tagSet: ReadonlySet<string>): string {
  return config.items
    .filter((it) => evaluate(it.when, tagSet))
    .map((it) => it.id)
    .join(',');
}

/**
 * Would any answer to this question change the list, given the tags already chosen?
 * Lets the app skip questions that cannot matter (e.g. "abroad?" if nothing depends on it).
 */
function isRelevant(config: Config, q: Question, picked: string[]): boolean {
  const baseline = matchingIds(config, new Set(closeTags(config, picked).keys()));
  return q.options.some((o) => matchingIds(config, new Set(closeTags(config, [...picked, o.tag]).keys())) !== baseline);
}

export function buildTrip(config: Config, answers: Answers): TripResult {
  const picked: string[] = [];
  const visibleQuestions: Question[] = [];
  let nights = 0;

  // Questions are processed in order: whether one is shown depends only on earlier answers.
  for (const q of config.questions) {
    const tagsSoFar = new Set(closeTags(config, picked).keys());
    if (!evaluate(q.askIf, tagsSoFar)) continue;
    if (!isRelevant(config, q, picked)) continue;
    visibleQuestions.push(q);
    const chosen = (answers[q.id] ?? []).filter((t) => q.options.some((o) => o.tag === t));
    for (const t of q.type === 'single' ? chosen.slice(0, 1) : chosen) {
      picked.push(t);
      const opt = q.options.find((o) => o.tag === t);
      if (opt?.nights !== undefined) nights = Math.max(nights, opt.nights);
    }
  }

  const via = closeTags(config, picked);
  const tagSet = new Set(via.keys());
  const items: ListEntry[] = [];
  const optional: ListEntry[] = [];
  const tasks: ListEntry[] = [];

  for (const item of config.items) {
    if (!evaluate(item.when, tagSet)) continue;
    const { present, absent } = justify(item.when, tagSet);
    const reasons = [
      ...[...new Set(present)].map((t) => describeTag(config, t, via)),
      ...[...new Set(absent)].map((t) => `not ${tagLabel(config, t)}`),
    ];
    const entry: ListEntry = { item, qty: computeQty(item.qty, nights), reasons };
    if (item.isTask) tasks.push(entry);
    else if (item.optional) optional.push(entry);
    else items.push(entry);
  }

  return { visibleQuestions, tags: via, nights, items, optional, tasks };
}

/** Northern-hemisphere meteorological seasons. */
export function seasonForDate(d: Date): 'winter' | 'spring' | 'summer' | 'autumn' {
  const m = d.getMonth(); // 0 = Jan
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'autumn';
}

export function defaultAnswers(config: Config, today: Date = new Date()): Answers {
  const answers: Answers = {};
  for (const q of config.questions) {
    if (q.default === undefined) continue;
    const defs = Array.isArray(q.default) ? q.default : [q.default];
    answers[q.id] = defs.map((d) => (d === 'season-from-date' ? seasonForDate(today) : d));
  }
  return answers;
}
