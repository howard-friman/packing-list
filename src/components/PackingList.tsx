import { useState, type Dispatch, type SetStateAction } from 'react';
import { TASK_CATEGORY, type Config } from '../engine/config';
import { tagLabel, type ListEntry, type TripResult } from '../engine/engine';
import type { TripState } from '../storage';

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
  removable: 'remove' | 'unadd' | 'delete';
}

const toRow = (e: ListEntry, removable: Row['removable']): Row => ({
  id: e.item.id,
  name: e.item.name,
  category: e.item.category,
  qty: e.qty,
  note: e.item.note,
  reasons: e.reasons,
  removable,
});

export function PackingList({ config, result, trip, setTrip, onEditTrip }: Props) {
  const [showWhy, setShowWhy] = useState(false);
  const [hidePacked, setHidePacked] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState(config.categories[0]?.id ?? '');

  const removed = new Set(trip.removed);
  const checked = new Set(trip.checked);
  const added = new Set(trip.added);

  const rows: Row[] = [
    ...result.items.filter((e) => !removed.has(e.item.id)).map((e) => toRow(e, 'remove')),
    ...result.optional.filter((e) => added.has(e.item.id)).map((e) => toRow(e, 'unadd')),
    ...trip.custom.map((c) => ({ ...c, reasons: ['Added for this trip'], removable: 'delete' as const })),
    ...result.tasks.map((e) => toRow(e, 'remove')).filter((r) => !removed.has(r.id)),
  ];
  const suggestions = result.optional.filter((e) => !added.has(e.item.id));
  const removedEntries = [...result.items, ...result.tasks].filter((e) => removed.has(e.item.id));

  const packable = rows.filter((r) => r.category !== TASK_CATEGORY);
  const done = packable.filter((r) => checked.has(r.id)).length;

  const toggleList = (key: 'checked' | 'added' | 'removed', id: string) =>
    setTrip((t) => ({ ...t, [key]: t[key].includes(id) ? t[key].filter((x) => x !== id) : [...t[key], id] }));

  const removeRow = (r: Row) => {
    if (r.removable === 'remove') toggleList('removed', r.id);
    else if (r.removable === 'unadd') toggleList('added', r.id);
    else setTrip((t) => ({ ...t, custom: t.custom.filter((c) => c.id !== r.id) }));
  };

  const addCustom = () => {
    const name = newName.trim();
    if (!name) return;
    setTrip((t) => ({ ...t, custom: [...t.custom, { id: `custom/${Date.now()}`, name, category: newCat }] }));
    setNewName('');
  };

  const summary = result.visibleQuestions
    .flatMap((q) => (trip.answers[q.id] ?? []).map((t) => q.options.find((o) => o.tag === t)?.label ?? tagLabel(config, t)))
    .join(' · ');

  return (
    <section className="list">
      <div className="list-head">
        <button className="summary" onClick={onEditTrip} title="Change trip">
          {summary || 'Set up your trip'} <span aria-hidden>✎</span>
        </button>
        <div className="progress" aria-label={`${done} of ${packable.length} packed`}>
          <div className="bar" style={{ width: packable.length ? `${(100 * done) / packable.length}%` : 0 }} />
        </div>
        <div className="toggles">
          <span>
            {done}/{packable.length} packed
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
        const visible = hidePacked ? catRows.filter((r) => !checked.has(r.id)) : catRows;
        if (!catRows.length) return null;
        const catDone = catRows.filter((r) => checked.has(r.id)).length;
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
                {visible.map((r) => (
                  <li key={r.id} className={checked.has(r.id) ? 'row done' : 'row'}>
                    <label>
                      <input type="checkbox" checked={checked.has(r.id)} onChange={() => toggleList('checked', r.id)} />
                      <span className="name">
                        {r.name}
                        {r.qty !== undefined && r.qty > 0 && <span className="qty">×{r.qty}</span>}
                        {r.note && <span className="note">{r.note}</span>}
                        {showWhy && r.reasons.length > 0 && <span className="why">← {r.reasons.join(' + ')}</span>}
                      </span>
                    </label>
                    <button className="x" aria-label={`Remove ${r.name}`} onClick={() => removeRow(r)}>
                      ×
                    </button>
                  </li>
                ))}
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
              <button key={e.item.id} className="chip" onClick={() => toggleList('added', e.item.id)} title={e.item.note}>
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
              <button key={e.item.id} className="chip" onClick={() => toggleList('removed', e.item.id)}>
                ↺ {e.item.name}
              </button>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
