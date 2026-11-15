"use client";

import dynamic from "next/dynamic";
import { Component, type ReactNode, useEffect } from "react";
import { useSim } from "@/store/useSim";
import { ControlsPanel, ViewToggle } from "./ControlsPanel";
import { ResultsPanel } from "./ResultsPanel";
import { Timeline } from "./Timeline";

const VERTICAL_EXAGGERATION_LABEL = "Deformación vertical ×10";

const SoilScene = dynamic(() => import("./scene/SoilScene"), {
  ssr: false,
  loading: () => <SceneMessage text="Cargando escena 3D…" />,
});

function SceneMessage({ text }: { text: string }) {
  return <div className="flex h-full items-center justify-center p-6 text-center text-sm text-stone-400">{text}</div>;
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <SceneMessage text="Este navegador no pudo iniciar la vista 3D (WebGPU o WebGL2). Las gráficas y los resultados siguen disponibles." />
      );
    }
    return this.props.children;
  }
}

export function Simulator() {
  const backend = useSim((s) => s.backend);

  useEffect(() => {
    let last = performance.now();
    let handle = requestAnimationFrame(function loop(now) {
      useSim.getState().tick(Math.min(0.1, (now - last) / 1000));
      last = now;
      handle = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(handle);
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-stone-950 text-stone-100 lg:h-screen">
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <h1 className="text-base font-semibold tracking-tight">Simulador de licuefacción de suelos</h1>
        {backend && <span className="font-mono text-xs text-stone-400">{backend}</span>}
      </header>
      <div className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[270px_minmax(0,1fr)_340px]">
        <div className="order-2 lg:order-none lg:contents">
          <ControlsPanel />
        </div>
        <main className="relative order-1 h-[55vh] lg:order-none lg:h-auto lg:min-h-0">
          <SceneBoundary>
            <SoilScene />
          </SceneBoundary>
          <span className="pointer-events-none absolute bottom-3 left-3 rounded bg-black/60 px-2 py-1 text-xs text-stone-200">
            {VERTICAL_EXAGGERATION_LABEL} · Arrastra para girar
          </span>
          <div className="absolute right-3 top-3">
            <ViewToggle />
          </div>
        </main>
        <div className="order-3 lg:order-none lg:contents">
          <ResultsPanel />
        </div>
      </div>
      <Timeline />
    </div>
  );
}
