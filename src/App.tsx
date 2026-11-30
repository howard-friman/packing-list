import { useEffect, useMemo, useState } from 'react';
import defaultYaml from '../config/packing.yaml?raw';
import { ConfigError, loadConfig, type Config } from './engine/config';
import { buildTrip, defaultAnswers } from './engine/engine';
import { loadConfigOverride, loadTrip, saveConfigOverride, saveTrip, type TripState } from './storage';
import { TripQuestions } from './components/TripQuestions';
import { PackingList } from './components/PackingList';
import { ConfigEditor } from './components/ConfigEditor';

type Tab = 'trip' | 'list' | 'config';

const defaultConfig = loadConfig(defaultYaml);

function initialConfig(): { yaml: string; config: Config; warning?: string } {
  const override = loadConfigOverride();
  if (override) {
    try {
      return { yaml: override, config: loadConfig(override) };
    } catch (e) {
      const msg = e instanceof ConfigError ? e.problems.join('; ') : String(e);
      return { yaml: defaultYaml, config: defaultConfig, warning: `Your edited config has problems, so the default is in use: ${msg}` };
    }
  }
  return { yaml: defaultYaml, config: defaultConfig };
}

const freshTrip = (config: Config): TripState => ({
  answers: defaultAnswers(config),
  checked: [],
  added: [],
  removed: [],
  custom: [],
});

export function App() {
  const [{ yaml, config, warning }, setConfigState] = useState(initialConfig);
  const [trip, setTrip] = useState<TripState>(() => loadTrip() ?? freshTrip(config));
  const [tab, setTab] = useState<Tab>(() => (loadTrip() ? 'list' : 'trip'));

  useEffect(() => {
    saveTrip(trip);
  }, [trip]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  const result = useMemo(() => buildTrip(config, trip.answers), [config, trip.answers]);

  const applyConfig = (newYaml: string | null) => {
    if (newYaml === null) {
      saveConfigOverride(null);
      setConfigState({ yaml: defaultYaml, config: defaultConfig });
    } else {
      const parsed = loadConfig(newYaml); // throws ConfigError for the editor to show
      saveConfigOverride(newYaml);
      setConfigState({ yaml: newYaml, config: parsed });
    }
  };


  return (
    <div className="app">
      <header className="topbar">
        <h1>Packing</h1>
        <nav className="tabs" role="tablist">
          {(['trip', 'list', 'config'] as Tab[]).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'tab active' : 'tab'} onClick={() => setTab(t)}>
              {t === 'trip' ? 'Trip' : t === 'list' ? 'List' : 'Config'}
            </button>
          ))}
        </nav>
      </header>
      {warning && <p className="banner warn">{warning}</p>}
      <main>
        {tab === 'trip' && (
          <TripQuestions
            config={config}
            result={result}
            trip={trip}
            onChange={(answers) => setTrip((t) => ({ ...t, answers }))}
            onReplace={(t) => {
              setTrip(t);
              setTab('list');
            }}
            onNewTrip={() => setTrip(freshTrip(config))}
            onDone={() => setTab('list')}
          />
        )}
        {tab === 'list' && <PackingList config={config} result={result} trip={trip} setTrip={setTrip} onEditTrip={() => setTab('trip')} />}
        {tab === 'config' && <ConfigEditor yaml={yaml} isDefault={yaml === defaultYaml} onApply={applyConfig} />}
      </main>
    </div>
  );
}
