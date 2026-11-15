# Simulador de licuefacción de suelos

Simulador web educativo: configura un suelo y un sismo, y observa en 3D cómo sube la presión de poros, el suelo se licúa y luego se asienta.

Herramienta educativa con métodos empíricos simplificados. **No apta para diseño de ingeniería.**

## Uso

```bash
npm install
npm run dev    # http://localhost:3000
npm test       # pruebas del motor
```

Stack: Next.js, React Three Fiber, Three.js `WebGPURenderer` con TSL, Zustand, Tailwind y KaTeX. Si el navegador no tiene WebGPU, Three.js usa WebGL2.

## Arquitectura

- `src/engine/`: motor físico en TypeScript puro, sin dependencias de UI. `simulate()` precalcula toda la línea de tiempo.
- `src/store/useSim.ts`: escenario, resultado y posición de reproducción.
- `src/components/scene/`: escena 3D. Las partículas se mueven en el vertex shader solo a partir del fotograma actual, sin estado acumulado, por lo que la línea de tiempo se puede recorrer hacia atrás.
- `src/components/`: paneles, gráficas y línea de tiempo.

Las partículas ilustran el resultado del motor; no calculan física.

## Modelo

| Etapa | Método |
| --- | --- |
| Aceleración pico | Joyner y Boore (1981), sitio en roca |
| Demanda | CSR de Seed e Idriss, `rd` de Liao y Whitman |
| Resistencia | CRR y MSF de Youd et al. (2001), corrección por finos incluida |
| Generación de presión | Seed y Booker, ciclos equivalentes de Seed et al. (1975) |
| Disipación | Consolidación 1D con diferencias finitas explícitas |
| Asentamiento | Yoshimine et al. (2006), Idriss y Boulanger (2008) |
| Severidad | LPI de Iwasaki et al. (1982) |

### Limitaciones conocidas

- Perfil 1D de 20 m con tres capas; sin efectos 2D o 3D, ni corrección `Kσ`.
- Saturación: multiplicador lineal aproximado sobre CRR (tendencia de Yoshimi et al., 1989, y Okamura y Soga, 2006) y corte en 50%. Solo afecta a la capa principal; la presión estática sigue siendo hidrostática y `cv` no cambia.
- Limo: usa las mismas curvas de arena con corrección máxima por finos. Arcilla: se trata como no licuable; no modela ablandamiento cíclico.
- La aceleración no incluye amplificación de sitio. Joyner y Boore se extrapola por encima de Mw 7.7.
- El acelerograma es sintético y solo reparte los ciclos en el tiempo.
- El edificio no modifica los esfuerzos del suelo. Su inclinación y los volcanes de arena son ilustrativos.
- La deformación vertical se muestra exagerada ×10.
- Los escenarios "Inspirado en" son aproximaciones didácticas, no reconstrucciones de los sitios.
- Ecuaciones pendientes de revisión contra las fuentes originales y por un geotécnico.
