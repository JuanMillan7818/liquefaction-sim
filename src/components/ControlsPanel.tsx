"use client";

import { PRESETS } from "@/engine/presets";
import type { Scenario, SoilType } from "@/engine/simulate";
import { useSim, type ViewMode } from "@/store/useSim";

interface SliderProps {
  label: string;
  hint: string;
  field: Exclude<keyof Scenario, "soilType">;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

function Slider({ label, hint, field, min, max, step, unit = "" }: SliderProps) {
  const value = useSim((s) => s.scenario[field]);
  const setScenario = useSim((s) => s.setScenario);
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm text-stone-200">
        {label}
        <span className="font-mono text-stone-100">
          {value}
          {unit && ` ${unit}`}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => setScenario({ [field]: Number(event.target.value) })}
        className="mt-1 w-full cursor-pointer accent-orange-500"
      />
      <span className="block text-xs leading-snug text-stone-400">{hint}</span>
    </label>
  );
}

const SOILS: { id: SoilType; label: string; hint: string }[] = [
  { id: "arena", label: "Arenoso", hint: "Se licúa con facilidad y drena rápido." },
  { id: "limo", label: "Limoso", hint: "Algo más resistente; drena unas 10 veces más lento." },
  { id: "arcilla", label: "Arcilloso", hint: "Plástico y cohesivo: no se licúa." },
];

const VIEWS: { id: ViewMode; label: string; hint: string }[] = [
  { id: "real", label: "Realista", hint: "Color natural; el suelo licuado se ve saturado." },
  { id: "ru", label: "Presión", hint: "ru: azul = sin exceso de presión, rojo = licuado." },
  { id: "fs", label: "Seguridad", hint: "FS: azul ≥ 2 (seguro), amarillo = 1, rojo cercano a 0." },
];

export function ControlsPanel() {
  const presetId = useSim((s) => s.presetId);
  const applyPreset = useSim((s) => s.applyPreset);
  const soilType = useSim((s) => s.scenario.soilType);
  const setScenario = useSim((s) => s.setScenario);
  const activeNote = PRESETS.find((p) => p.id === presetId)?.note;

  return (
    <aside className="flex flex-col gap-5 overflow-y-auto border-r border-white/10 bg-stone-900/60 p-4">
      <section>
        <label className="panel-title block" htmlFor="preset">
          Escenario
        </label>
        <select
          id="preset"
          value={presetId ?? ""}
          onChange={(event) => applyPreset(event.target.value)}
          className="w-full cursor-pointer rounded border border-white/15 bg-stone-800 px-2 py-2 text-sm text-stone-100"
        >
          {presetId === null && <option value="">Personalizado</option>}
          {PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
        {activeNote && <p className="mt-2 text-xs leading-snug text-stone-400">{activeNote}</p>}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="panel-title">Sismo</h2>
        <Slider
          label="Magnitud"
          hint="Más magnitud → más ciclos de carga."
          field="magnitude"
          min={5}
          max={8.5}
          step={0.1}
          unit="Mw"
        />
        <Slider
          label="Distancia"
          hint="Más cerca → mayor aceleración."
          field="distanceKm"
          min={1}
          max={200}
          step={1}
          unit="km"
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="panel-title">Suelo</h2>
        <div>
          <span id="soil-type" className="block text-sm text-stone-200">
            Tipo de suelo
          </span>
          <div role="group" aria-labelledby="soil-type" className="mt-1 grid grid-cols-3 gap-1">
            {SOILS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={soilType === option.id}
                onClick={() => setScenario({ soilType: option.id })}
                className={`cursor-pointer rounded px-1 py-2 text-xs transition-colors ${
                  soilType === option.id
                    ? "bg-orange-600 font-medium text-black"
                    : "bg-stone-800 text-stone-200 hover:bg-stone-700"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
          <span className="mt-1 block text-xs leading-snug text-stone-400">
            {SOILS.find((option) => option.id === soilType)?.hint}
          </span>
        </div>
        <Slider
          label="Saturación de agua"
          hint="Poros llenos de agua bajo el freático. Menos agua → más resistencia; bajo 50% no licúa."
          field="saturationPct"
          min={0}
          max={100}
          step={5}
          unit="%"
        />
        {soilType !== "arcilla" && (
          <Slider
            label="Compacidad (N₁)₆₀"
            hint="Golpes SPT: bajo = suelta, ≥ 30 = no licúa."
            field="n160"
            min={2}
            max={35}
            step={1}
          />
        )}
        {soilType === "arena" && (
          <Slider
            label="Finos"
            hint="Más limo → más resistencia cíclica."
            field="finesPct"
            min={0}
            max={50}
            step={1}
            unit="%"
          />
        )}
        <Slider
          label="Espesor de la capa"
          hint="Capa principal del tipo elegido."
          field="sandThicknessM"
          min={2}
          max={14}
          step={0.5}
          unit="m"
        />
        <Slider
          label="Costra superior de arcilla"
          hint="Poco permeable: retiene la presión debajo."
          field="capThicknessM"
          min={0}
          max={4}
          step={0.25}
          unit="m"
        />
        <Slider
          label="Nivel freático"
          hint="Profundidad del agua: solo el suelo bajo ella se licúa."
          field="waterTableM"
          min={0}
          max={8}
          step={0.25}
          unit="m"
        />
      </section>
    </aside>
  );
}

export function ViewToggle() {
  const view = useSim((s) => s.view);
  const setView = useSim((s) => s.setView);
  const activeHint = VIEWS.find((v) => v.id === view)?.hint;

  return (
    <div className="w-56 rounded bg-black/60 p-2">
      <div role="group" aria-label="Modo de vista" className="grid grid-cols-3 gap-1">
        {VIEWS.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={view === option.id}
            onClick={() => setView(option.id)}
            className={`cursor-pointer rounded px-1 py-2 text-xs transition-colors ${
              view === option.id
                ? "bg-orange-600 font-medium text-black"
                : "bg-stone-800 text-stone-200 hover:bg-stone-700"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs leading-snug text-stone-300">{activeHint}</p>
    </div>
  );
}
