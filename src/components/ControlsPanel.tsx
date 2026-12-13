"use client";

import { useId } from "react";
import type { Building, FallMode, Foundation, Structure } from "@/engine/building";
import { PRESETS } from "@/engine/presets";
import type { Scenario, SoilType } from "@/engine/simulate";
import { useSim, type ViewMode } from "@/store/useSim";

interface RangeFieldProps {
  label: string;
  hint: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  unit?: string;
}

function RangeField({ label, hint, value, onChange, min, max, step, unit = "" }: RangeFieldProps) {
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
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 w-full cursor-pointer accent-orange-500"
      />
      <span className="block text-xs leading-snug text-stone-400">{hint}</span>
    </label>
  );
}

type SliderProps = Omit<RangeFieldProps, "value" | "onChange"> & {
  field: Exclude<keyof Scenario, "soilType" | "pgaG">;
};

function Slider({ field, ...props }: SliderProps) {
  const value = useSim((s) => s.scenario[field]);
  const setScenario = useSim((s) => s.setScenario);
  return <RangeField {...props} value={value} onChange={(next) => setScenario({ [field]: next })} />;
}

interface Option<T> {
  id: T;
  label: string;
  hint: string;
}

interface ChoiceProps<T> {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
}

function Choice<T extends string>({ label, options, value, onChange }: ChoiceProps<T>) {
  const labelId = useId();
  return (
    <div>
      <span id={labelId} className="block text-sm text-stone-200">
        {label}
      </span>
      <div role="group" aria-labelledby={labelId} className="mt-1 flex gap-1">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={value === option.id}
            onClick={() => onChange(option.id)}
            className={`flex-1 cursor-pointer rounded px-1 py-2 text-xs transition-colors ${
              value === option.id
                ? "bg-orange-600 font-medium text-black"
                : "bg-stone-800 text-stone-200 hover:bg-stone-700"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <span className="mt-1 block text-xs leading-snug text-stone-400">
        {options.find((option) => option.id === value)?.hint}
      </span>
    </div>
  );
}

const SOILS: Option<SoilType>[] = [
  { id: "arena", label: "Arenoso", hint: "Se licúa con facilidad y drena rápido." },
  { id: "limo", label: "Limoso", hint: "Algo más resistente; drena unas 10 veces más lento." },
  { id: "arcilla", label: "Arcilloso", hint: "Plástico y cohesivo: no se licúa." },
];

const PGA_SOURCES: Option<"distancia" | "manual">[] = [
  { id: "distancia", label: "Por distancia", hint: "Se estima con magnitud y distancia; válida para sismos superficiales." },
  { id: "manual", label: "Registrada", hint: "Tú fijas el valor, por ejemplo el de un acelerógrafo. La distancia deja de influir." },
];

const FALLS: Option<FallMode>[] = [
  { id: "auto", label: "Calculada", hint: "El modelo decide si resiste, se inclina, vuelca o colapsa." },
  { id: "vuelco", label: "Vuelco", hint: "Forzado: gira entero sobre su base." },
  { id: "colapso", label: "Colapso", hint: "Forzado: los pisos caen uno sobre otro." },
];

const FOUNDATIONS: Option<Foundation>[] = [
  { id: "superficial", label: "Superficial", hint: "Se apoya en el suelo que puede licuarse." },
  { id: "pilotes", label: "Pilotes", hint: "Llevan la carga a la capa firme." },
];

const STRUCTURES: Option<Structure>[] = [
  { id: "sismorresistente", label: "Sismorresistente", hint: "Diseñada para disipar la sacudida." },
  { id: "fragil", label: "Frágil", hint: "Sin refuerzo sísmico: cede con menos aceleración." },
];

const VIEWS: Option<ViewMode>[] = [
  { id: "real", label: "Realista", hint: "Color natural; el suelo licuado se ve saturado." },
  { id: "ru", label: "Presión", hint: "ru: azul = sin exceso de presión, rojo = licuado." },
  { id: "fs", label: "Seguridad", hint: "FS: azul ≥ 2 (seguro), amarillo = 1, rojo cercano a 0." },
];

function BuildingControls() {
  const building = useSim((s) => s.building);
  const setBuilding = useSim((s) => s.setBuilding);
  const choose =
    <K extends keyof Building>(key: K) =>
    (value: Building[K]) =>
      setBuilding({ [key]: value });

  return (
    <section className="flex flex-col gap-3">
      <h2 className="panel-title">Edificio</h2>
      <Choice label="Caída" options={FALLS} value={building.fall} onChange={choose("fall")} />
      <RangeField
        label="Pisos"
        hint="Más pisos → más peso y más esbelto."
        value={building.floors}
        onChange={choose("floors")}
        min={2}
        max={8}
        step={1}
      />
      <RangeField
        label="Ancho de la base"
        hint="Base ancha → más difícil de volcar."
        value={building.widthM}
        onChange={choose("widthM")}
        min={6}
        max={10}
        step={0.5}
        unit="m"
      />
      <Choice label="Cimentación" options={FOUNDATIONS} value={building.foundation} onChange={choose("foundation")} />
      <Choice label="Estructura" options={STRUCTURES} value={building.structure} onChange={choose("structure")} />
    </section>
  );
}

export function ControlsPanel() {
  const presetId = useSim((s) => s.presetId);
  const applyPreset = useSim((s) => s.applyPreset);
  const applyCustom = useSim((s) => s.applyCustom);
  const soilType = useSim((s) => s.scenario.soilType);
  const pgaG = useSim((s) => s.scenario.pgaG);
  const currentPga = useSim((s) => s.result.pga);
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
          onChange={(event) => (event.target.value ? applyPreset(event.target.value) : applyCustom())}
          className="w-full cursor-pointer rounded border border-white/15 bg-stone-800 px-2 py-2 text-sm text-stone-100"
        >
          {PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
          <option value="">Personalizado</option>
        </select>
        <p className="mt-2 text-xs leading-snug text-stone-400">
          {activeNote ?? "Tus valores: ajusta sismo, suelo y edificio. Se conservan si pruebas otro escenario."}
        </p>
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
        <Choice
          label="Aceleración pico"
          options={PGA_SOURCES}
          value={pgaG === null ? "distancia" : "manual"}
          onChange={(source) =>
            setScenario({ pgaG: source === "manual" ? Math.max(0.05, Math.round(currentPga * 100) / 100) : null })
          }
        />
        {pgaG === null ? (
          <Slider
            label="Distancia"
            hint="Más cerca → mayor aceleración."
            field="distanceKm"
            min={1}
            max={250}
            step={1}
            unit="km"
          />
        ) : (
          <RangeField
            label="Aceleración registrada"
            hint="Más aceleración → más presión de poros y más daño."
            value={pgaG}
            onChange={(next) => setScenario({ pgaG: next })}
            min={0.05}
            max={1.7}
            step={0.01}
            unit="g"
          />
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="panel-title">Suelo</h2>
        <Choice
          label="Tipo de suelo"
          options={SOILS}
          value={soilType}
          onChange={(next) => setScenario({ soilType: next })}
        />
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

      <BuildingControls />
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
