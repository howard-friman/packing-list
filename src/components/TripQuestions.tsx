import type { Answers, TripResult } from '../engine/engine';

interface Props {
  result: TripResult;
  answers: Answers;
  onChange: (a: Answers) => void;
  onDone: () => void;
  onNewTrip: () => void;
}

export function TripQuestions({ result, answers, onChange, onDone, onNewTrip }: Props) {
  const toggle = (qid: string, tag: string, multi: boolean) => {
    const current = answers[qid] ?? [];
    const next = multi ? (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]) : current.includes(tag) ? [] : [tag];
    onChange({ ...answers, [qid]: next });
  };

  return (
    <section className="questions">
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
        <button
          className="ghost"
          onClick={() => {
            if (confirm('Start a new trip? This clears your ticks and changes.')) onNewTrip();
          }}
        >
          New trip
        </button>
      </div>
    </section>
  );
}
