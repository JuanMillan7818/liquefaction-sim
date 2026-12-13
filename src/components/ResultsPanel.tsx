"use client";

import { useMemo } from "react";
import { buildingExplanation, type Outcome, tiltAt } from "@/engine/building";
import { maxRuAt, type SimulationResult } from "@/engine/simulate";
import { useSim } from "@/store/useSim";
import { EquationsPanel } from "./EquationsPanel";
import { LineChart } from "./LineChart";

const DEPTH_TICKS = [0, 5, 10, 15, 20].map((value) => ({ value, label: `${value}` }));
const FS_DISPLAY_MAX = 3;

const SEVERITY_STYLE: Record<SimulationResult["severity"], string> = {
  nula: "text-emerald-300",
  baja: "text-yellow-300",
  alta: "text-orange-400",
  "muy alta": "text-red-400",
};

const OUTCOME_STYLE: Record<Outcome, string> = {
  "en pie": "text-emerald-300",
  inclinado: "text-yellow-300",
  vuelco: "text-red-400",
  colapso: "text-red-400",
};

function BuildingMetrics() {
  const building = useSim((s) => s.buildingResult);
  const playhead = useSim((s) => s.playhead);
  const { capacityKpa, loadKpa, demandG, strengthG, outcome, forced } = building;
  return (
    <section>
      <h2 className="panel-title">Edificio</h2>
      <dl className="m-0 grid grid-cols-2 gap-2">
        <Metric
          label={forced ? "Resultado (forzado)" : "Resultado final"}
          value={outcome}
          valueClass={OUTCOME_STYLE[outcome]}
        />
        <Metric label="Inclinación" value={`${((tiltAt(building, playhead) * 180) / Math.PI).toFixed(0)}°`} />
        <Metric
          label="Capacidad / carga (kPa)"
          value={capacityKpa === Infinity ? "suficiente" : `${capacityKpa.toFixed(0)} / ${loadKpa}`}
        />
        <Metric label="Sacudida / resist. (g)" value={`${demandG.toFixed(2)} / ${strengthG.toFixed(2)}`} />
      </dl>
      <p className="mt-2 text-xs leading-snug text-stone-400">{buildingExplanation(building)}</p>
    </section>
  );
}

function Metric({ label, value, valueClass = "text-stone-50" }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="rounded border border-white/10 bg-stone-800/60 px-2 py-1.5">
      <dt className="text-xs text-stone-400">{label}</dt>
      <dd className={`m-0 font-mono text-base ${valueClass}`}>{value}</dd>
    </div>
  );
}

export function ResultsPanel() {
  const result = useSim((s) => s.result);
  const playhead = useSim((s) => s.playhead);
  const frame = Math.floor(playhead);
  const { waterTableM } = result.scenario;

  const timeline = useMemo(() => {
    const frames = Float32Array.from({ length: result.frames }, (_, i) => i);
    const ru = Float32Array.from(frames, (i) => maxRuAt(result, i));
    return { frames, ru };
  }, [result]);

  const fsClipped = useMemo(
    () => Float32Array.from(result.fs, (value) => Math.min(value, FS_DISPLAY_MAX)),
    [result],
  );
  const ruProfile = result.ru.subarray(frame * result.cells, (frame + 1) * result.cells);

  const waterMarker = { value: waterTableM, label: "freático" };
  const settlementNow = result.settlement[frame * result.cells];

  return (
    <aside className="flex flex-col gap-4 overflow-y-auto border-l border-white/10 bg-stone-900/60 p-4">
      <section>
        <h2 className="panel-title">Resultado</h2>
        <dl className="m-0 grid grid-cols-2 gap-2">
          <Metric label="Aceleración pico" value={`${result.pga.toFixed(2)} g`} />
          <Metric label="FS mínimo" value={result.minFs === Infinity ? "no licuable" : result.minFs.toFixed(2)} />
          <Metric
            label={`Severidad (LPI ${result.lpi.toFixed(0)})`}
            value={result.severity}
            valueClass={SEVERITY_STYLE[result.severity]}
          />
          <Metric
            label="Asentamiento"
            value={`${(settlementNow * 100).toFixed(0)} / ${(result.settlementFinalM * 100).toFixed(0)} cm`}
          />
        </dl>
      </section>

      <BuildingMetrics />

      <LineChart
        title="ru máximo (tras el sismo, tiempo en escala log)"
        orientation="time"
        domain={timeline.frames}
        values={timeline.ru}
        valueRange={[0, 1]}
        cursor={playhead}
        domainMarkers={[{ value: result.shakeFrames, label: "fin sismo" }]}
        domainTicks={[0, result.shakeFrames, result.frames - 1]
          .filter((value, i, all) => all.indexOf(value) === i)
          .map((value) => ({ value, label: formatTime(result.time[value]) }))}
        formatDomain={(f) => formatTime(result.time[f])}
        formatValue={(v) => `ru ${v.toFixed(2)}`}
      />

      <div className="grid grid-cols-2 gap-2">
        <LineChart
          title="ru por profundidad (m)"
          orientation="depth"
          width={150}
          height={190}
          domain={result.depth}
          values={ruProfile}
          valueRange={[0, 1]}
          domainMarkers={[waterMarker]}
          domainTicks={DEPTH_TICKS}
          formatDomain={(d) => `${d.toFixed(1)} m`}
          formatValue={(v) => `ru ${v.toFixed(2)}`}
        />
        <LineChart
          title="FS por profundidad (m)"
          orientation="depth"
          width={150}
          height={190}
          domain={result.depth}
          values={fsClipped}
          valueRange={[0, FS_DISPLAY_MAX]}
          valueMarkers={[{ value: 1, label: "FS=1" }]}
          domainMarkers={[waterMarker]}
          domainTicks={DEPTH_TICKS}
          formatDomain={(d) => `${d.toFixed(1)} m`}
          formatValue={(v) => (v >= FS_DISPLAY_MAX ? "FS ≥ 3" : `FS ${v.toFixed(2)}`)}
        />
      </div>

      <EquationsPanel />

      <p className="text-xs leading-snug text-stone-400">
        Herramienta educativa con métodos empíricos simplificados. No apta para diseño de ingeniería.
      </p>
    </aside>
  );
}

export function formatTime(seconds: number): string {
  if (seconds < 90) return `${seconds.toFixed(0)} s`;
  if (seconds < 5400) return `${(seconds / 60).toFixed(0)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}
