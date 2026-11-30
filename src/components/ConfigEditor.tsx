import { useState } from 'react';
import { ConfirmButton } from './ConfirmButton';
import { ConfigError } from '../engine/config';

interface Props {
  yaml: string;
  isDefault: boolean;
  /** Throws ConfigError if the YAML is invalid. null = reset to the bundled default. */
  onApply: (yaml: string | null) => void;
}

export function ConfigEditor({ yaml, isDefault, onApply }: Props) {
  const [text, setText] = useState(yaml);
  const [problems, setProblems] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  const apply = () => {
    try {
      onApply(text);
      setProblems([]);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (e) {
      setProblems(e instanceof ConfigError ? e.problems : [String(e)]);
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/yaml' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'packing.yaml';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="config">
      <p className="muted">
        {isDefault ? 'Using the config bundled with the app.' : 'Using your edited config (saved on this device).'} Edits here are saved in this
        browser only. To make them permanent, download the file and commit it as <code>config/packing.yaml</code>.
      </p>
      <textarea spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} aria-label="Config YAML" />
      {problems.length > 0 && (
        <ul className="problems">
          {problems.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
      <div className="trip-actions">
        <button className="primary" onClick={apply}>
          {saved ? 'Saved ✓' : 'Check & save'}
        </button>
        <button className="ghost" onClick={download}>
          Download
        </button>
        {!isDefault && (
          <ConfirmButton
            className="ghost"
            confirmLabel="Tap again to discard edits"
            onConfirm={() => {
              onApply(null);
              location.reload();
            }}
          >
            Reset to default
          </ConfirmButton>
        )}
      </div>
    </section>
  );
}
