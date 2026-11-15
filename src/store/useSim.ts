import { create } from "zustand";
import { PRESETS } from "@/engine/presets";
import { type Scenario, type SimulationResult, simulate } from "@/engine/simulate";

export type ViewMode = "real" | "ru" | "fs";

/** Wall-clock seconds used to play the whole post-shaking dissipation. */
const POST_PLAYBACK_S = 15;
const SHAKE_FRAMES_PER_S = 10;

interface SimState {
  scenario: Scenario;
  presetId: string | null;
  result: SimulationResult;
  playhead: number;
  playing: boolean;
  speed: number;
  view: ViewMode;
  backend: string | null;
  setScenario: (patch: Partial<Scenario>) => void;
  applyPreset: (id: string) => void;
  play: () => void;
  pause: () => void;
  restart: () => void;
  seek: (playhead: number) => void;
  tick: (deltaS: number) => void;
  setSpeed: (speed: number) => void;
  setView: (view: ViewMode) => void;
  setBackend: (backend: string) => void;
}

const initial = PRESETS[0];

export const useSim = create<SimState>((set, get) => ({
  scenario: initial.scenario,
  presetId: initial.id,
  result: simulate(initial.scenario),
  playhead: 0,
  playing: false,
  speed: 1,
  view: "real",
  backend: null,
  setScenario: (patch) => {
    const scenario = { ...get().scenario, ...patch };
    set({ scenario, presetId: null, result: simulate(scenario), playhead: 0, playing: false });
  },
  applyPreset: (id) => {
    const preset = PRESETS.find((p) => p.id === id);
    if (!preset) return;
    set({
      scenario: preset.scenario,
      presetId: id,
      result: simulate(preset.scenario),
      playhead: 0,
      playing: false,
    });
  },
  play: () => {
    const { playhead, result } = get();
    set({ playing: true, playhead: playhead >= result.frames - 1 ? 0 : playhead });
  },
  pause: () => set({ playing: false }),
  restart: () => set({ playhead: 0, playing: true }),
  seek: (playhead) => set({ playhead, playing: false }),
  tick: (deltaS) => {
    const { playhead, playing, result, speed } = get();
    if (!playing) return;
    const postFrames = Math.max(1, result.frames - result.shakeFrames);
    const rate = playhead < result.shakeFrames ? SHAKE_FRAMES_PER_S : postFrames / POST_PLAYBACK_S;
    const next = playhead + rate * speed * deltaS;
    if (next >= result.frames - 1) set({ playhead: result.frames - 1, playing: false });
    else set({ playhead: next });
  },
  setSpeed: (speed) => set({ speed }),
  setView: (view) => set({ view }),
  setBackend: (backend) => set({ backend }),
}));
