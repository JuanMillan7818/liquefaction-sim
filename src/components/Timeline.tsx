"use client";

import { buildingExplanation, damageProgress } from "@/engine/building";
import { maxRuAt, noLiquefactionReason, type SimulationResult } from "@/engine/simulate";
import { useSim } from "@/store/useSim";
import { formatTime } from "./ResultsPanel";

const SPEEDS = [0.5, 1, 2];

function phaseMessage(frame: number, maxRu: number, result: SimulationResult): string {
  if (frame === 0) return "Estado inicial: los granos se apoyan entre sí y el agua ocupa los poros sin presión adicional.";
  const reason = noLiquefactionReason(result);
  if (reason && (result.minFs === Infinity || frame >= result.shakeFrames)) return reason;
  if (frame < result.shakeFrames) {
    if (maxRu >= 0.95) return "Licuefacción: el agua soporta toda la carga. Sin contacto entre granos, el suelo fluye como un líquido.";
    if (maxRu >= 0.3) return "La presión de poros sube: el agua no alcanza a salir y los granos empiezan a separarse.";
    return "Las ondas sacuden el suelo: cada ciclo tiende a compactar los granos y empuja el agua.";
  }
  if (maxRu > 0.1) return "Después del sismo: el agua drena hacia arriba, arrastra arena y el suelo se reacomoda y asienta.";
  return "Presión disipada: el suelo recupera resistencia, pero queda más denso y asentado.";
}

export function Timeline() {
  const result = useSim((s) => s.result);
  const buildingResult = useSim((s) => s.buildingResult);
  const playhead = useSim((s) => s.playhead);
  const playing = useSim((s) => s.playing);
  const speed = useSim((s) => s.speed);
  const { play, pause, restart, seek, setSpeed } = useSim.getState();
  const frame = Math.floor(playhead);
  const damage = damageProgress(buildingResult, playhead);
  const message =
    damage > 0 && damage < 1
      ? buildingExplanation(buildingResult)
      : phaseMessage(frame, maxRuAt(result, frame), result);

  return (
    <footer className="sticky bottom-0 z-10 border-t border-white/10 bg-stone-900 px-4 py-3">
      <p aria-live="polite" className="mb-2 min-h-5 text-sm text-stone-100">
        {message}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={playing ? pause : frame === 0 ? restart : play}
          className="min-w-32 cursor-pointer rounded bg-orange-600 px-4 py-2 text-sm font-medium text-black transition-colors hover:bg-orange-500"
        >
          {playing ? "Pausar" : frame === 0 ? "Iniciar sismo" : "Continuar"}
        </button>
        <button
          type="button"
          onClick={restart}
          className="cursor-pointer rounded bg-stone-800 px-3 py-2 text-sm text-stone-100 transition-colors hover:bg-stone-700"
        >
          Reiniciar
        </button>
        <input
          type="range"
          aria-label="Línea de tiempo"
          min={0}
          max={result.frames - 1}
          step={0.1}
          value={playhead}
          onChange={(event) => seek(Number(event.target.value))}
          className="min-w-40 flex-1 cursor-pointer accent-orange-500"
        />
        <span className="w-16 text-right font-mono text-sm text-stone-100">{formatTime(result.time[frame])}</span>
        <div role="group" aria-label="Velocidad" className="flex gap-1">
          {SPEEDS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={speed === option}
              onClick={() => setSpeed(option)}
              className={`cursor-pointer rounded px-2 py-2 font-mono text-xs transition-colors ${
                speed === option ? "bg-stone-200 text-black" : "bg-stone-800 text-stone-200 hover:bg-stone-700"
              }`}
            >
              {option}x
            </button>
          ))}
        </div>
      </div>
    </footer>
  );
}
