// Global application state (Zustand vanilla store — no React required) with localStorage persistence
// for visitor preferences and locally captured leads.
import { createStore } from 'zustand/vanilla';
import type { FinishId, Lead, PartId, QualityTier } from '../types';

const PREF_KEY = 'hippo.prefs.v1';
const LEAD_KEY = 'hippo.leads.v1';

export interface AppState {
  // visitor preferences (persisted)
  finish: FinishId;
  // runtime
  tier: QualityTier; // active quality tier (4K default or QA override)
  reducedMotion: boolean;
  exploded: number; // 0 assembled .. 1 exploded (driven by scroll)
  manualExplode: boolean; // user took over the assembly slider
  inspectedPart: PartId | null;
  presentedPart: PartId | null; // service object pulled out for presentation
  selectedService: string | null; // service currently selected in the services section
  heavyweight: boolean; // hidden mode
  assistantOpen: boolean;
  scrollSection: number; // continuous section coordinate
  introDone: boolean;
  leads: Lead[];
  set: (patch: Partial<AppState>) => void;
  addLead: (lead: Lead) => void;
}

function loadPrefs(): Partial<Pick<AppState, 'finish'>> {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    return raw ? (JSON.parse(raw) as Partial<AppState>) : {};
  } catch {
    return {};
  }
}

function loadLeads(): Lead[] {
  try {
    const raw = localStorage.getItem(LEAD_KEY);
    return raw ? (JSON.parse(raw) as Lead[]) : [];
  } catch {
    return [];
  }
}

const prefs = loadPrefs();

export const store = createStore<AppState>((set, get) => ({
  finish: prefs.finish ?? 'titanium',
  tier: 'high',
  reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  exploded: 0,
  manualExplode: false,
  inspectedPart: null,
  presentedPart: null,
  selectedService: null,
  heavyweight: false,
  assistantOpen: false,
  scrollSection: 0,
  introDone: false,
  leads: loadLeads(),
  set: (patch) => set(patch),
  addLead: (lead) => {
    const leads = [lead, ...get().leads].slice(0, 50);
    set({ leads });
    try {
      localStorage.setItem(LEAD_KEY, JSON.stringify(leads));
    } catch {
      /* storage unavailable — the lead is still shown in the UI */
    }
  },
}));

// Persist only visitor preferences.
store.subscribe((state, prev) => {
  if (state.finish !== prev.finish) {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ finish: state.finish }));
    } catch {
      /* ignore */
    }
  }
});

export const setState = store.setState;
export const getState = store.getState;
