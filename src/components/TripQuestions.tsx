import { useState } from 'react';
import { ConfirmButton } from './ConfirmButton';
import type { Config } from '../engine/config';
import { presetAnswers, type Answers, type TripResult } from '../engine/engine';
import { loadPresets, savePresets, type SavedPreset, type TripState } from '../storage';

interface Props {
  config: Config;
  result: TripResult;
  trip: TripState;
  onChange: (a: Answers) => void;
  /** Replace the whole trip (used by presets and "New trip"). */
  onReplace: (t: TripState) => void;
  onNewTrip: () => void;
  onDone: () => void;
}

const hasProgress = (t: TripState) => t.checked.length > 0 || t.removed.length > 0 || t.custom.length > 0;

export function TripQuestions({ config, result, trip, onChange, onReplace, onNewTrip, onDone }: Props) {
  const [saved, setSaved] = useState<SavedPreset[]>(loadPresets);
  const [naming, setNaming] = useState<string | null>(null);
  const answers = trip.answers;

  const toggle = (qid: string, tag: string, multi: boolean) => {
    const current = answers[qid] ?? [];
    const next = multi ? (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]) : current.includes(tag) ? [] : [tag];
    onChange({ ...answers, [qid]: next });
  };

  const usePreset = (p: { name: string; answers: Answers; added?: string[]; custom?: SavedPreset['custom'] }) => {
    onReplace({ answers: presetAnswers(config, p), checked: [], removed: [], added: p.added ?? [], custom: p.custom ?? [] });
  };

  const saveCurrent = (raw: string) => {
    const name = raw.trim();
    if (!name) return;
    setNaming(null);
    const next = [...saved.filter((p) => p.name !== name), { name, answers: trip.answers, added: trip.added, custom: trip.custom }];
    setSaved(next);
    savePresets(next);
  };

  const deletePreset = (name: string) => {
    const next = saved.filter((p) => p.name !== name);
    setSaved(next);
    savePresets(next);
  };

  const presets = [...config.presets.map((p) => ({ ...p, local: false })), ...saved.map((p) => ({ ...p, local: true }))];

  return (
    <section className="questions">
      {presets.length > 0 && (
        <fieldset className="question presets">
          <legend>Start from a preset</legend>
          <div className="chips">
            {presets.map((p) => (
              <span key={`${p.local}-${p.name}`} className="preset">
                <ConfirmButton className="chip" needsConfirm={hasProgress(trip)} confirmLabel="Tap again: clears ticks" onConfirm={() => usePreset(p)}>
                  {p.name}
                </ConfirmButton>
                {p.local && (
                  <ConfirmButton className="preset-x" aria-label={`Delete preset ${p.name}`} confirmLabel="Delete?" onConfirm={() => deletePreset(p.name)}>
                    ×
                  </ConfirmButton>
                )}
              </span>
            ))}
          </div>
        </fieldset>
      )}

      {result.visibleQuestions.map((q) => (
        <fieldset key={q.id} className="question">
          <legend>
            {q.prompt}
            {q.hint && <span className="hint"> · {q.hint}</span>}
          </legend>
          <div className="chips">
            {q.options.map((o) => {
              const on = (answers[q.id] ?? []).includes(o.tag);
              return (
                <button key={o.tag} type="button" className={on ? 'chip on' : 'chip'} aria-pressed={on} onClick={() => toggle(q.id, o.tag, q.type === 'multi')}>
                  {o.label}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}

      <div className="trip-actions">
        <button className="primary" onClick={onDone}>
          See list · {result.items.length} items
        </button>
        <button className="ghost" onClick={() => setNaming(naming === null ? '' : null)}>
          Save as preset
        </button>
        <ConfirmButton className="ghost" needsConfirm={hasProgress(trip)} confirmLabel="Tap again to clear" onConfirm={onNewTrip}>
          New trip
        </ConfirmButton>
      </div>
      {naming !== null && (
        <form
          className="add-custom"
          onSubmit={(e) => {
            e.preventDefault();
            saveCurrent(naming);
          }}
        >
          <input id="preset-name" autoFocus placeholder="Preset name, e.g. Cornwall surf weekend" value={naming} onChange={(e) => setNaming(e.target.value)} />
          <button type="submit">Save</button>
          <button type="button" onClick={() => setNaming(null)}>
            Cancel
          </button>
        </form>
      )}
    </section>
  );
}
