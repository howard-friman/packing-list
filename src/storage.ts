import type { Answers } from './engine/engine';

export interface CustomItem {
  id: string;
  name: string;
  category: string;
}

export interface TripState {
  answers: Answers;
  /** Item ids ticked off. */
  checked: string[];
  /** Optional item ids added to this trip. */
  added: string[];
  /** Item ids removed from this trip. */
  removed: string[];
  /** One-off items added for this trip only. */
  custom: CustomItem[];
}

const TRIP_KEY = 'packing:trip:v1';
const CONFIG_KEY = 'packing:config:v1';

function read<T>(key: string): T | null {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable (private mode etc.) — app still works for this session */
  }
}

export const loadTrip = () => read<TripState>(TRIP_KEY);
export const saveTrip = (t: TripState) => write(TRIP_KEY, t);
export const loadConfigOverride = () => read<string>(CONFIG_KEY);
export const saveConfigOverride = (yaml: string | null) => write(CONFIG_KEY, yaml);

const VIEW_KEY = 'packing:view:v1';
/** Whose list this device shows ("all" or a person's tag). */
export const loadView = () => read<string>(VIEW_KEY);
export const saveView = (v: string) => write(VIEW_KEY, v);

export interface SavedPreset {
  name: string;
  answers: Answers;
  /** Optional items you usually add on this kind of trip. */
  added: string[];
  custom: CustomItem[];
}

const PRESETS_KEY = 'packing:presets:v1';
export const loadPresets = () => read<SavedPreset[]>(PRESETS_KEY) ?? [];
export const savePresets = (p: SavedPreset[]) => write(PRESETS_KEY, p);
