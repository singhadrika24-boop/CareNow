import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { CareData } from '../domain/types';
import { seedData } from '../data/seed';
import { snapshot } from '../engine/actions';
import { initialiseScenario, runEvent, scenarioById } from '../engine/simulation';

export type Role = 'supervisor' | 'nurse';

export interface Session {
  role: Role;
  userId: string;
  name: string;
}

export interface Toast {
  id: number;
  tone: 'success' | 'info' | 'warning' | 'error';
  text: string;
}

export interface SimControl {
  scenarioId: string;
  applied: number;
  playing: boolean;
  baseline: CareData | null;
}

interface CareNowStore {
  data: CareData;
  /** State before the most recent change — used to explain why scores moved. */
  previous: CareData | null;
  session: Session | null;
  /** True right after a deliberate logout, so route guards send the user home, not to /login. */
  loggedOut: boolean;
  sim: SimControl;
  toasts: Toast[];
  login: (s: Session) => void;
  logout: () => void;
  /** Apply a pure engine transition. Optional toast confirms the result. */
  act: (fn: (d: CareData) => CareData, message?: string) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
  dismissToast: (id: number) => void;
  resetDemo: () => void;
  loadScenario: (id: string) => void;
  nextEvent: () => void;
  setPlaying: (playing: boolean) => void;
}

const freshData = () => snapshot(seedData(), 'Start');
let toastId = 0;

export const useCareNow = create<CareNowStore>()(
  persist(
    (set, get) => ({
      data: freshData(),
      previous: null,
      session: null,
      loggedOut: false,
      sim: { scenarioId: 'standard', applied: 0, playing: false, baseline: null },
      toasts: [],
      login: (session) => set({ session, loggedOut: false }),
      logout: () => set({ session: null, loggedOut: true }),
      act: (fn, message) => {
        set((s) => ({ previous: s.data, data: fn(s.data) }));
        if (message) get().toast(message, 'success');
      },
      toast: (text, tone = 'info') => {
        toastId += 1;
        const id = toastId;
        set((s) => ({ toasts: [...s.toasts.slice(-3), { id, tone, text }] }));
        setTimeout(() => get().dismissToast(id), 4500);
      },
      dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
      resetDemo: () => {
        set({ data: freshData(), previous: null, sim: { scenarioId: 'standard', applied: 0, playing: false, baseline: null } });
        get().toast('Demo reset to the start of the synthetic shift.', 'info');
      },
      loadScenario: (id) => {
        const data = initialiseScenario(scenarioById(id));
        set({ data, previous: null, sim: { scenarioId: id, applied: 0, playing: false, baseline: data } });
      },
      nextEvent: () => {
        const { sim, data } = get();
        const scenario = scenarioById(sim.scenarioId);
        const ev = scenario.events[sim.applied];
        if (!ev) {
          set({ sim: { ...sim, playing: false } });
          return;
        }
        const baseline = sim.baseline ?? data;
        set({ previous: data, data: runEvent(data, ev), sim: { ...sim, baseline, applied: sim.applied + 1, playing: sim.playing && sim.applied + 1 < scenario.events.length } });
      },
      setPlaying: (playing) => set((s) => ({ sim: { ...s.sim, playing } })),
    }),
    {
      name: 'carenow-demo-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ data: s.data, session: s.session, sim: { ...s.sim, playing: false } }),
      version: 1,
    },
  ),
);

export const allStaff = (d: CareData) => [...d.nurses, ...d.incomingNurses];
