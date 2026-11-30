import { useState, type Dispatch, type SetStateAction } from 'react';
import { TASK_CATEGORY, type Config } from '../engine/config';
import { tagLabel, type ListEntry, type TripResult } from '../engine/engine';
import { loadView, saveView, type TripState } from '../storage';

interface Props {
  config: Config;
  result: TripResult;
  trip: TripState;
  setTrip: Dispatch<SetStateAction<TripState>>;
  onEditTrip: () => void;
}

interface Row {
  id: string;
  name: string;
  category: string;
  qty?: number;
  note?: string;
  reasons: string[];
  /** People this personal item is for (undefined = shared). */
  people?: string[];
  removable: 'remove' | 'unadd' | 'delete';
}

const toRow = (e: ListEntry, removable: Row['removable']): Row => ({
  id: e.item.id,
  name: e.item.name,
  category: e.item.category,
  qty: e.qty,
  note: e.item.note,
  reasons: e.reasons,
  people: e.people,
  removable,
});

/** Tick key: shared items are ticked once, personal items once per person. */
const key = (id: string, person?: string) => (person ? `${id}@${person}` : id);

export function PackingList({ config, result, trip, setTrip, onEditTrip }: Props) {
  const [showWhy, setShowWhy] = useState(false);
  const [hidePacked, setHidePacked] = useState(false);
  const [view, setViewState] = useState<string>(() => loadView() ?? 'all');
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState(config.categories[0]?.id ?? '');

  const personName = (tag: string) => config.people.find((p) => p.tag === tag)?.name ?? tagLabel(config, tag);
  const multiPeople = result.travellers.length > 1;
  const activeView = view !== 'all' && result.travellers.includes(view) ? view : 'all';
  const setView = (v: string) => {
    setViewState(v);
    saveView(v);
  };

  const removed = new Set(trip.removed);
  const checked = new Set(trip.checked);
  const added = new Set(trip.added);

  const allRows: Row[] = [
    ...result.items.filter((e) => !removed.has(e.item.id)).map((e) => toRow(e, 'remove')),
    ...result.optional.filter((e) => added.has(e.item.id)).map((e) => toRow(e, 'unadd')),
    ...trip.custom.map((c) => ({ ...c, reasons: ['Added for this trip'], removable: 'delete' as const })),
    ...result.tasks.filter((e) => !removed.has(e.item.id)).map((e) => toRow(e, 'remove')),
  ];

  // In a single person's view, show only their personal items plus shared ones.
  const rows = allRows
    .map((r) => (r.people && activeView !== 'all' ? { ...r, people: r.people.filter((p) => p === activeView) } : r))
    .filter((r) => !r.people || r.people.length > 0);

  const keysFor = (r: Row) => (r.people ? r.people.map((p) => key(r.id, p)) : [key(r.id)]);
  const isDone = (r: Row) => keysFor(r).every((k) => checked.has(k));

  const packable = rows.filter((r) => r.category !== TASK_CATEGORY);
  const totalTicks = packable.reduce((n, r) => n + keysFor(r).length, 0);
  const doneTicks = packable.reduce((n, r) => n + keysFor(r).filter((k) => checked.has(k)).length, 0);

  const suggestions = result.optional.filter((e) => !added.has(e.item.id));
  const removedEntries = [...result.items, ...result.tasks].filter((e) => removed.has(e.item.id));

  const toggleIn = (field: 'checked' | 'added' | 'removed', id: string) =>
    setTrip((t) => ({ ...t, [field]: t[field].includes(id) ? t[field].filter((x) => x !== id) : [...t[field], id] }));

  const toggleRow = (r: Row) => {
    const keys = keysFor(r);
    const done = keys.every((k) => checked.has(k));
    setTrip((t) => ({ ...t, checked: done ? t.checked.filter((k) => !keys.includes(k)) : [...new Set([...t.checked, ...keys])] }));
  };

  const removeRow = (r: Row) => {
    if (r.removable === 'remove') toggleIn('removed', r.id);
    else if (r.removable === 'unadd') toggleIn('added', r.id);
    else setTrip((t) => ({ ...t, custom: t.custom.filter((c) => c.id !== r.id) }));
  };

  const addCustom = () => {
    const name = newName.trim();
    if (!name) return;
    setTrip((t) => ({ ...t, custom: [...t.custom, { id: `custom/${Date.now()}`, name, category: newCat }] }));
    setNewName('');
  };

  const summary = result.visibleQuestions
    .filter((q) => !q.people)
    .flatMap((q) => (trip.answers[q.id] ?? []).filter((t) => q.options.some((o) => o.tag === t)).map((t) => q.options.find((o) => o.tag === t)!.label))
    .join(' · ');

  return (
    <section className="list">
      <div className="list-head">
        <button className="summary" onClick={onEditTrip} title="Change trip">
          {summary || 'Set up your trip'} <span aria-hidden>✎</span>
        </button>
        {multiPeople && (
          <div className="segmented" role="group" aria-label="Whose list">
            {['all', ...result.travellers].map((v) => (
              <button key={v} className={activeView === v ? 'seg on' : 'seg'} aria-pressed={activeView === v} onClick={() => setView(v)}>
                {v === 'all' ? 'Everyone' : personName(v)}
              </button>
            ))}
          </div>
        )}
        <div className="progress" aria-label={`${doneTicks} of ${totalTicks} packed`}>
          <div className="bar" style={{ width: totalTicks ? `${(100 * doneTicks) / totalTicks}%` : 0 }} />
        </div>
        <div className="toggles">
          <span>
            {doneTicks}/{totalTicks} packed
          </span>
          <label>
            <input type="checkbox" checked={showWhy} onChange={(e) => setShowWhy(e.target.checked)} /> Why?
          </label>
          <label>
            <input type="checkbox" checked={hidePacked} onChange={(e) => setHidePacked(e.target.checked)} /> Hide packed
          </label>
        </div>
      </div>

      {config.categories.map((cat) => {
        const catRows = rows.filter((r) => r.category === cat.id);
        if (!catRows.length) return null;
        const visible = hidePacked ? catRows.filter((r) => !isDone(r)) : catRows;
        const catDone = catRows.filter(isDone).length;
        return (
          <div key={cat.id} className={cat.id === TASK_CATEGORY ? 'category tasks' : 'category'}>
            <h2>
              <span>
                {cat.icon && <span className="icon">{cat.icon}</span>}
                {cat.name}
              </span>
              <span className="count">
                {catDone}/{catRows.length}
              </span>
            </h2>
            {visible.length === 0 ? (
              <p className="all-done">All packed ✓</p>
            ) : (
              <ul>
                {visible.map((r) => {
                  const perPersonTicks = r.people && r.people.length > 1;
                  const each = r.people && multiPeople && activeView === 'all';
                  return (
                    <li key={r.id} className={isDone(r) ? 'row done' : 'row'}>
                      <label>
                        <input type="checkbox" checked={isDone(r)} onChange={() => toggleRow(r)} />
                        <span className="name">
                          <span className="item-name">{r.name}</span>
                          {r.qty !== undefined && r.qty > 0 && (
                            <span className="qty">
                              ×{r.qty}
                              {perPersonTicks ? ' each' : ''}
                            </span>
                          )}
                          {each && !perPersonTicks && <span className="who">{personName(r.people![0])}</span>}
                          {r.note && <span className="note">{r.note}</span>}
                          {showWhy && r.reasons.length > 0 && <span className="why">← {r.reasons.join(' + ')}</span>}
                        </span>
                      </label>
                      {perPersonTicks && (
                        <div className="people-ticks">
                          {r.people!.map((p) => {
                            const on = checked.has(key(r.id, p));
                            return (
                              <button key={p} className={on ? 'tick on' : 'tick'} aria-pressed={on} onClick={() => toggleIn('checked', key(r.id, p))}>
                                {on ? '✓ ' : ''}
                                {personName(p)}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <button className="x" aria-label={`Remove ${r.name}`} onClick={() => removeRow(r)}>
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}

      {suggestions.length > 0 && (
        <div className="category extras">
          <h2>Maybe bring…</h2>
          <div className="chips">
            {suggestions.map((e) => (
              <button key={e.item.id} className="chip" onClick={() => toggleIn('added', e.item.id)} title={e.item.note}>
                + {e.item.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <form
        className="add-custom"
        onSubmit={(e) => {
          e.preventDefault();
          addCustom();
        }}
      >
        <input placeholder="Add something for this trip…" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <select value={newCat} onChange={(e) => setNewCat(e.target.value)} aria-label="Category">
          {config.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button type="submit">Add</button>
      </form>

      {removedEntries.length > 0 && (
        <details className="removed">
          <summary>Removed from this trip ({removedEntries.length})</summary>
          <div className="chips">
            {removedEntries.map((e) => (
              <button key={e.item.id} className="chip" onClick={() => toggleIn('removed', e.item.id)}>
                ↺ {e.item.name}
              </button>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
