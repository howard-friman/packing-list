import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config';
import { buildTrip, computeQty, defaultAnswers, presetAnswers, seasonForDate, type Answers } from './engine';

const config = loadConfig(readFileSync(new URL('../../config/packing.yaml', import.meta.url), 'utf8'));

const names = (a: Answers) => {
  const r = buildTrip(config, a);
  return new Set([...r.items, ...r.tasks].map((e) => e.item.name));
};

describe('the real config', () => {
  it('loads without problems', () => {
    expect(config.items.length).toBeGreaterThan(50);
  });

  it('packs a toothbrush for anything overnight but not a day trip', () => {
    expect(names({ duration: ['day-trip'] }).has('Toothbrush')).toBe(false);
    for (const d of ['overnight', 'weekend', 'week', 'month']) {
      expect(names({ duration: [d] }).has('Toothbrush')).toBe(true);
    }
  });

  it('needs surfing AND cold water for a wetsuit hood', () => {
    expect(names({ duration: ['weekend'], season: ['winter'], activities: ['surfing'] }).has('Wetsuit hood')).toBe(true);
    expect(names({ duration: ['weekend'], season: ['summer'], activities: ['surfing'] }).has('Wetsuit hood')).toBe(false);
    expect(names({ duration: ['weekend'], season: ['winter'], activities: ['running'] }).has('Wetsuit hood')).toBe(false);
  });

  it('packs a changing towel for surfing OR open water swimming', () => {
    expect(names({ activities: ['surfing'] }).has('Changing towel')).toBe(true);
    expect(names({ activities: ['open-water-swimming'] }).has('Changing towel')).toBe(true);
    expect(names({ activities: ['running'] }).has('Changing towel')).toBe(false);
  });

  it('only asks where you are staying for overnight trips', () => {
    const ids = (a: Answers) => buildTrip(config, a).visibleQuestions.map((q) => q.id);
    expect(ids({ duration: ['day-trip'] })).not.toContain('accommodation');
    expect(ids({ duration: ['weekend'] })).toContain('accommodation');
  });

  it('ignores answers to hidden questions', () => {
    expect(names({ duration: ['day-trip'], accommodation: ['tent'] }).has('Sleeping bag')).toBe(false);
    expect(names({ duration: ['weekend'], accommodation: ['tent'] }).has('Sleeping bag')).toBe(true);
  });

  it('brings the camp kitchen for a campervan', () => {
    const n = names({ duration: ['weekend'], accommodation: ['campervan'] });
    expect(n.has('Camping stove')).toBe(true);
    expect(n.has('Oats / porridge')).toBe(true);
    expect(n.has('Spare camping gas')).toBe(false); // only long weekend+
  });

  it('scales quantities with trip length', () => {
    const socks = (d: string) => buildTrip(config, { duration: [d] }).items.find((e) => e.item.name === 'Socks')?.qty;
    expect(socks('weekend')).toBe(4);
    expect(socks('month')).toBe(10);
  });

  it('explains why an item is included', () => {
    const r = buildTrip(config, { duration: ['weekend'], season: ['winter'], activities: ['surfing'] });
    expect(r.items.find((e) => e.item.name === 'Wetsuit hood')?.reasons).toEqual(['Surfing', 'Cold water (from Winter)']);
  });

  it('keeps optional items separate', () => {
    const r = buildTrip(config, { duration: ['weekend'] });
    expect(r.optional.map((e) => e.item.name)).toContain('Book');
    expect(r.items.map((e) => e.item.name)).not.toContain('Book');
  });
});

describe('people', () => {
  const entry = (a: Answers, name: string) => buildTrip(config, a).items.find((e) => e.item.name === name);

  it('packs personal items for each person and shared items once', () => {
    const both = { people: ['howard', 'charlotte'], duration: ['weekend'] };
    expect(entry(both, 'Toothbrush')?.people).toEqual(['howard', 'charlotte']);
    expect(entry(both, 'Toothpaste')?.people).toBeUndefined();
    expect(entry({ ...both, people: ['charlotte'] }, 'Toothbrush')?.people).toEqual(['charlotte']);
  });

  it('treats nobody picked as everybody', () => {
    expect(entry({ people: [], duration: ['weekend'] }, 'Toothbrush')?.people).toEqual(['howard', 'charlotte']);
  });

  it('lets a rule name a person', () => {
    const cfg = loadConfig(`
categories: [{ id: c, name: C }]
questions:
  - { id: people, prompt: Who, type: multi, people: true, options: [{ tag: a, label: A }, { tag: b, label: B }] }
items:
  - { name: Thing, category: c, each: true, when: b }
`);
    expect(buildTrip(cfg, { people: ['a', 'b'] }).items[0].people).toEqual(['b']);
    expect(buildTrip(cfg, { people: ['a'] }).items).toHaveLength(0);
  });
});

describe('multi-select answers', () => {
  it('combines seasons for a mixed trip', () => {
    const n = names({ duration: ['fortnight'], season: ['summer', 'winter'] });
    expect(n.has('Warm coat')).toBe(true);
    expect(n.has('Sun hat / cap')).toBe(true);
  });

  it('combines accommodation', () => {
    const n = names({ duration: ['week'], accommodation: ['tent', 'airbnb'] });
    expect(n.has('Sleeping bag')).toBe(true);
    expect(n.has('Spices & oil')).toBe(true);
  });

  it('makes skiing cold even in summer', () => {
    expect(names({ duration: ['week'], season: ['summer'], activities: ['skiing'] }).has('Warm coat')).toBe(true);
  });

  it('treats parkrun as running', () => {
    const n = names({ activities: ['parkrun'] });
    expect(n.has('Running trainers')).toBe(true);
    expect(n.has('parkrun barcode')).toBe(true);
  });
});

describe('presets', () => {
  it('loads presets from the config and layers them on defaults', () => {
    const p = config.presets.find((x) => x.name === 'Surf weekend in the van')!;
    const a = presetAnswers(config, p, new Date(2026, 0, 1));
    expect(a.activities).toEqual(['surfing']);
    expect(a.season).toEqual(['winter']);
    expect(names(a).has('Wetsuit hood')).toBe(true);
  });
});

describe('helpers', () => {
  it('computes quantities', () => {
    expect(computeQty(undefined, 3)).toBeUndefined();
    expect(computeQty({ base: 1, perNight: 1, max: 8 }, 2)).toBe(3);
    expect(computeQty({ perDay: 1, max: 7 }, 14)).toBe(7);
    expect(computeQty({ base: 1, perNight: 0.34 }, 2)).toBe(2);
  });

  it('picks the season from the date', () => {
    expect(seasonForDate(new Date(2026, 11, 1))).toBe('winter');
    expect(seasonForDate(new Date(2026, 3, 1))).toBe('spring');
    expect(seasonForDate(new Date(2026, 6, 1))).toBe('summer');
    expect(seasonForDate(new Date(2026, 9, 1))).toBe('autumn');
  });

  it('fills defaults', () => {
    expect(defaultAnswers(config, new Date(2026, 0, 5))).toEqual({ people: ['howard', 'charlotte'], duration: ['weekend'], season: ['winter'], destination: ['uk'] });
  });
});

describe('validation', () => {
  it('reports unknown tags, categories and loops together', () => {
    const bad = `
categories: [{ id: a, name: A }]
tags:
  x: { implies: [y] }
  y: { implies: [x] }
questions: []
items:
  - { name: Thing, category: nope, when: typo & x }
`;
    try {
      loadConfig(bad);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ConfigError);
      const p = (e as ConfigError).problems.join('\n');
      expect(p).toMatch(/loop/);
      expect(p).toMatch(/unknown category "nope"/);
      expect(p).toMatch(/unknown tag "typo"/);
    }
  });
});
