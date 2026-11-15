"use client";

import katex from "katex";
import "katex/dist/katex.min.css";
import { noLiquefactionReason } from "@/engine/simulate";
import { useSim } from "@/store/useSim";

function Formula({ tex }: { tex: string }) {
  // KaTeX escapes its output and every input here is a formatted number.
  const html = katex.renderToString(tex, { throwOnError: false, displayMode: true });
  return <div className="overflow-x-auto text-sm" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function EquationsPanel() {
  const result = useSim((s) => s.result);
  const cell = result.criticalCell;
  const liquefiable = result.minFs !== Infinity;

  return (
    <details className="rounded border border-white/10 bg-stone-800/40 px-3 py-2">
      <summary className="cursor-pointer text-sm text-stone-200">Ver ecuaciones y valores</summary>
      {liquefiable ? (
        <div className="mt-2 flex flex-col gap-1 text-xs text-stone-300">
          <p>Capa crítica a {result.depth[cell].toFixed(1)} m de profundidad.</p>
          <p>Demanda del sismo (Seed e Idriss):</p>
          <Formula
            tex={`CSR = 0.65\\,\\frac{a_{max}}{g}\\,\\frac{\\sigma_v}{\\sigma'_v}\\,r_d = 0.65 \\cdot ${result.pga.toFixed(2)} \\cdot \\frac{${result.sigmaV[cell].toFixed(0)}}{${result.sigmaEff[cell].toFixed(0)}} \\cdot r_d = ${result.csr[cell].toFixed(3)}`}
          />
          <p>Factor de seguridad (Youd et al., 2001):</p>
          <Formula
            tex={`FS = \\frac{CRR_{7.5} \\cdot MSF}{CSR} = \\frac{${result.crr[cell].toFixed(3)} \\cdot ${result.msf.toFixed(2)}}{${result.csr[cell].toFixed(3)}} = ${result.minFs.toFixed(2)}`}
          />
          {result.saturationFactor !== 1 && (
            <p>
              CRR incluye ×{result.saturationFactor.toFixed(2)} por aire en los poros (saturación{" "}
              {result.scenario.saturationPct}%). Ajuste didáctico aproximado.
            </p>
          )}
          <p>Licuefacción: el agua soporta la carga y el esfuerzo efectivo cae a cero.</p>
          <Formula tex={`\\sigma' = \\sigma - u, \\qquad r_u = \\frac{\\Delta u}{\\sigma'_{v0}} \\to 1`} />
          <p>Disipación posterior por consolidación 1D:</p>
          <Formula tex={`\\frac{\\partial u}{\\partial t} = c_v \\frac{\\partial^2 u}{\\partial z^2}`} />
        </div>
      ) : (
        <p className="mt-2 text-xs text-stone-300">{noLiquefactionReason(result)}</p>
      )}
    </details>
  );
}
