import { create } from "zustand";
import { type Building, type BuildingResult, DEFAULT_BUILDING, evaluateBuilding } from "@/engine/building";
import { PRESETS } from "@/engine/presets";
import { type Scenario, type SimulationResult, simulate } from "@/engine/simulate";

export type ViewMode = "real" | "ru" | "fs";

/** Wall-clock seconds used to play the whole post-shaking dissipation. */
const POST_PLAYBACK_S = 15;
const SHAKE_FRAMES_PER_S = 10;

interface SimState {
  scenario: Scenario;
  /** Null while the user is on their own scenario. */
  presetId: string | null;
  /** Last user-edited scenario, restored when they return to the custom option. */
  custom: Scenario | null;
  result: SimulationResult;
  building: Building;
  buildingResult: BuildingResult;
  playhead: number;
  playing: boolean;
  speed: number;
  view: ViewMode;
  backend: string | null;
  setScenario: (patch: Partial<Scenario>) => void;
  applyPreset: (id: string) => void;
  applyCustom: () => void;
  setBuilding: (patch: Partial<Building>) => void;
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
const initialResult = simulate(initial.scenario);

/** State for a scenario, rewound to the start. */
function loadScenario(scenario: Scenario, building: Building) {
  const result = simulate(scenario);
  return { scenario, result, buildingResult: evaluateBuilding(building, result), playhead: 0, playing: false };
}

export const useSim = create<SimState>((set, get) => ({
  scenario: initial.scenario,
  presetId: initial.id,
  custom: null,
  result: initialResult,
  building: DEFAULT_BUILDING,
  buildingResult: evaluateBuilding(DEFAULT_BUILDING, initialResult),
  playhead: 0,
  playing: false,
  speed: 1,
  view: "real",
  backend: null,
  setScenario: (patch) => {
    const scenario = { ...get().scenario, ...patch };
    set({ ...loadScenario(scenario, get().building), presetId: null, custom: scenario });
  },
  applyPreset: (id) => {
    const preset = PRESETS.find((p) => p.id === id);
    if (!preset) return;
    set({ ...loadScenario(preset.scenario, get().building), presetId: id });
  },
  applyCustom: () => {
    const { custom, scenario, building } = get();
    const next = custom ?? scenario;
    set({ ...loadScenario(next, building), presetId: null, custom: next });
  },
  setBuilding: (patch) => {
    const building = { ...get().building, ...patch };
    set({ building, buildingResult: evaluateBuilding(building, get().result), playhead: 0, playing: false });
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
