"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, extend, useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  color,
  cos,
  float,
  instancedBufferAttribute,
  mix,
  positionLocal,
  sin,
  smoothstep,
  texture,
  time,
  uniform,
  vec2,
  vec3,
} from "three/tsl";
import * as THREE from "three/webgpu";
import { type Building as BuildingSpec, damageProgress, FLOOR_HEIGHT_M, tiltAt } from "@/engine/building";
import { COLUMN_DEPTH_M, type LayerKind, type Scenario, type SoilType } from "@/engine/simulate";
import { useSim, type ViewMode } from "@/store/useSim";

extend(THREE as unknown as Parameters<typeof extend>[0]);

const WIDTH = 30;
const LENGTH = 12;
const PARTICLES = 90000;
const BOIL_SPOTS = 7;
const EJECTA_PER_SPOT = 40;

/** Vertical deformation is too small to see at scale, so it is exaggerated. */
export const VERTICAL_EXAGGERATION = 10;
/** Scene metres per g of acceleration. This module only loads in the browser. */
const SHAKE_SCALE = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.32 : 1.6;
const BUILDING_DEPTH = 7;
/** Puts the facade on the cut face, so the piles can be shown in section. */
const BUILDING_Z = LENGTH / 2 - BUILDING_DEPTH / 2 - 0.1;
/** Fraction of its height a storey keeps once crushed. */
const CRUSHED_HEIGHT = 0.22;
const DEBRIS = 160;

const LAYER_COLORS: Record<Exclude<LayerKind, "sand">, THREE.Color> = {
  cap: new THREE.Color("#6e4f35"),
  base: new THREE.Color("#7d7468"),
};
const SOIL_COLORS: Record<SoilType, THREE.Color> = {
  arena: new THREE.Color("#c9a56b"),
  limo: new THREE.Color("#a7a08c"),
  arcilla: new THREE.Color("#a0603c"),
};
const GRASS = new THREE.Color("#55703a");
const DRY_TINT = 1.08;
const WET_TINT = 0.62;

function layerAtDepth(z: number, s: Scenario): LayerKind {
  if (z < s.capThicknessM) return "cap";
  if (z < s.capThicknessM + s.sandThicknessM) return "sand";
  return "base";
}

function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

/** Grains concentrate on the visible faces; the interior is hidden by the core. */
function placeGrains(count: number) {
  const random = seededRandom(1234567);
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const zone = random();
    let x = (random() - 0.5) * WIDTH;
    let y = -random() * COLUMN_DEPTH_M;
    let z = (random() - 0.5) * LENGTH;
    if (zone < 0.45) z = LENGTH / 2 - random() * 0.7;
    else if (zone < 0.65) x = WIDTH / 2 - random() * 0.7;
    else if (zone < 0.8) x = -WIDTH / 2 + random() * 0.7;
    else y = -random() * 0.7;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    seeds[i] = random();
  }
  return { positions, seeds };
}

function createGrains() {
  const { positions, seeds } = placeGrains(PARTICLES);
  const colors = new Float32Array(PARTICLES * 3);
  const colorAttr = new THREE.InstancedBufferAttribute(colors, 3);

  const soilData = new Uint8Array(4 * 80);
  const soilTexture = new THREE.DataTexture(soilData, 1, 80, THREE.RGBAFormat, THREE.UnsignedByteType);
  soilTexture.minFilter = THREE.LinearFilter;
  soilTexture.magFilter = THREE.LinearFilter;
  soilTexture.needsUpdate = true;

  const uShake = uniform(0);
  const uSettleMax = uniform(1);
  const uViewRu = uniform(0);
  const uViewFs = uniform(0);

  const base = instancedBufferAttribute(
    new THREE.InstancedBufferAttribute(positions, 3),
  ) as unknown as THREE.Node<"vec3">;
  const seed = instancedBufferAttribute(
    new THREE.InstancedBufferAttribute(seeds, 1),
  ) as unknown as THREE.Node<"float">;
  const tint = instancedBufferAttribute(colorAttr) as unknown as THREE.Node<"vec3">;

  const depth01 = base.y.negate().div(COLUMN_DEPTH_M);
  const soil = texture(soilTexture, vec2(float(0.5), depth01)).level(float(0));
  const ru = soil.r;
  const agitation = ru.mul(ru);

  // Stateless motion: position depends only on the current frame, so the
  // timeline can be scrubbed backwards.
  const jitter = vec3(
    sin(time.mul(7).add(seed.mul(91))),
    cos(time.mul(5).add(seed.mul(53))),
    sin(time.mul(6).add(seed.mul(29))),
  ).mul(agitation.mul(0.2));
  const shake = vec3(uShake.mul(float(1).sub(depth01.mul(0.4))), 0, 0);
  const settle = vec3(0, soil.g.mul(uSettleMax).mul(VERTICAL_EXAGGERATION).negate(), 0);
  const scale = seed.mul(0.09).add(0.09);

  const material = new THREE.MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  material.positionNode = positionLocal.mul(scale).add(base).add(jitter).add(shake).add(settle);

  const cool = color("#2f6db5");
  const warm = color("#e8c34a");
  const hot = color("#d8392b");
  const ramp = (v: typeof ru) =>
    mix(mix(cool, warm, smoothstep(0, 0.5, v)), hot, smoothstep(0.5, 1, v));
  const liquefied = mix(tint, color("#4f7f9c"), smoothstep(0.35, 1, ru).mul(0.7));
  // Blue stands for safe soil at FS = 2 and red for failure below FS = 1.
  const fsHeat = ramp(float(1).sub(soil.b));
  material.colorNode = mix(mix(liquefied, ramp(ru), uViewRu), fsHeat, uViewFs);

  const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), material, PARTICLES);
  const identity = new THREE.Matrix4();
  for (let i = 0; i < PARTICLES; i++) mesh.setMatrixAt(i, identity);
  mesh.frustumCulled = false;

  return { mesh, positions, colors, colorAttr, soilData, soilTexture, uShake, uSettleMax, uViewRu, uViewFs };
}

type GrainSystem = ReturnType<typeof createGrains>;

function paintGrains(grains: GrainSystem, scenario: Scenario) {
  const random = seededRandom(7654321);
  const shade = new THREE.Color();
  for (let i = 0; i < PARTICLES; i++) {
    const z = -grains.positions[i * 3 + 1];
    const layer = layerAtDepth(z, scenario);
    shade.copy(z < 0.18 ? GRASS : layer === "sand" ? SOIL_COLORS[scenario.soilType] : LAYER_COLORS[layer]);
    // Only the main layer's moisture depends on the saturation control.
    const wet = layer === "sand" ? THREE.MathUtils.lerp(DRY_TINT, WET_TINT, scenario.saturationPct / 100) : WET_TINT;
    shade.multiplyScalar((z < scenario.waterTableM ? DRY_TINT : wet) * (0.82 + random() * 0.3));
    shade.toArray(grains.colors, i * 3);
  }
  grains.colorAttr.needsUpdate = true;
}

function setGrainView(grains: GrainSystem, view: ViewMode) {
  grains.uViewRu.value = view === "ru" ? 1 : 0;
  grains.uViewFs.value = view === "fs" ? 1 : 0;
}

function disposeGrains(grains: GrainSystem) {
  grains.mesh.geometry.dispose();
  (grains.mesh.material as THREE.Material).dispose();
  grains.soilTexture.dispose();
  grains.mesh.dispose();
}

function updateGrains(grains: GrainSystem) {
  const { result, playhead } = useSim.getState();
  const f0 = Math.floor(playhead);
  const f1 = Math.min(f0 + 1, result.frames - 1);
  const a = playhead - f0;
  const { cells, ru, settlement, fs, settlementFinalM } = result;
  const settleMax = settlementFinalM > 0 ? settlementFinalM : 1;
  for (let i = 0; i < cells; i++) {
    const ruValue = ru[f0 * cells + i] * (1 - a) + ru[f1 * cells + i] * a;
    const settleValue = settlement[f0 * cells + i] * (1 - a) + settlement[f1 * cells + i] * a;
    grains.soilData[i * 4] = ruValue * 255;
    grains.soilData[i * 4 + 1] = (settleValue / settleMax) * 255;
    grains.soilData[i * 4 + 2] = (Math.min(fs[i], 2) / 2) * 255;
    grains.soilData[i * 4 + 3] = 255;
  }
  grains.soilTexture.needsUpdate = true;
  grains.uSettleMax.value = settleMax;
  const accel = result.accelG[f0] * (1 - a) + result.accelG[f1] * a;
  grains.uShake.value = accel * SHAKE_SCALE;
}

function Grains() {
  const grains = useMemo(() => createGrains(), []);
  const scenario = useSim((s) => s.scenario);
  const view = useSim((s) => s.view);

  useLayoutEffect(() => paintGrains(grains, scenario), [grains, scenario]);
  useEffect(() => setGrainView(grains, view), [grains, view]);
  useEffect(() => () => disposeGrains(grains), [grains]);
  useFrame(() => updateGrains(grains));

  return <primitive object={grains.mesh} />;
}

function frameState() {
  const { result, playhead } = useSim.getState();
  const f0 = Math.floor(playhead);
  const f1 = Math.min(f0 + 1, result.frames - 1);
  const a = playhead - f0;
  const lerp = (x: number, y: number) => x * (1 - a) + y * a;
  return {
    settle:
      lerp(result.settlement[f0 * result.cells], result.settlement[f1 * result.cells]) *
      VERTICAL_EXAGGERATION,
    shake: lerp(result.accelG[f0], result.accelG[f1]) * SHAKE_SCALE,
    boil: lerp(result.boil[f0], result.boil[f1]),
  };
}

/** The building sits at the left edge so there is room to fall to the right. */
function buildingCenterX(building: BuildingSpec) {
  return -WIDTH / 2 + 1 + building.widthM / 2;
}

function smooth(value: number) {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

const hash = (i: number, salt: number) => {
  const value = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

function Storey({ width }: { width: number }) {
  const columns = Math.max(2, Math.round(width / 2.6));
  const spacing = width / columns;
  return (
    <group>
      <mesh position={[0, FLOOR_HEIGHT_M / 2, 0]}>
        <boxGeometry args={[width, FLOOR_HEIGHT_M - 0.12, BUILDING_DEPTH]} />
        <meshStandardMaterial color="#9aa3ad" roughness={0.75} />
      </mesh>
      <mesh position={[0, FLOOR_HEIGHT_M - 0.06, 0]}>
        <boxGeometry args={[width + 0.2, 0.14, BUILDING_DEPTH + 0.2]} />
        <meshStandardMaterial color="#6f7780" roughness={0.9} />
      </mesh>
      {Array.from({ length: columns }, (_, c) => (
        <mesh key={c} position={[(c - (columns - 1) / 2) * spacing, FLOOR_HEIGHT_M / 2, BUILDING_DEPTH / 2 + 0.02]}>
          <planeGeometry args={[1.3, 1.3]} />
          <meshStandardMaterial color="#26394d" roughness={0.25} metalness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function Building() {
  const building = useSim((s) => s.building);
  const capThicknessM = useSim((s) => s.scenario.capThicknessM);
  const sandThicknessM = useSim((s) => s.scenario.sandThicknessM);
  const pivot = useRef<THREE.Group>(null);
  const storeys = useRef<(THREE.Group | null)[]>([]);
  const { floors, widthM } = building;
  const onPiles = building.foundation === "pilotes";
  // Piles reach just into the firm layer.
  const pileLength = Math.min(COLUMN_DEPTH_M - 0.5, capThicknessM + sandThicknessM + 1.5);

  // Stateless like the grains: the pose depends only on the playhead.
  useFrame(() => {
    if (!pivot.current) return;
    const { buildingResult, playhead } = useSim.getState();
    const { settle, shake } = frameState();
    const tilt = tiltAt(buildingResult, playhead);
    // Rotating about the right edge lifts the left one; sinking hides that while the tilt is small.
    const sink = 0.5 * widthM * Math.sin(tilt) * Math.cos(tilt);
    pivot.current.position.set(
      buildingCenterX(building) + widthM / 2 + shake,
      -(onPiles ? 0 : settle) - sink,
      BUILDING_Z,
    );
    pivot.current.rotation.z = -tilt;

    const damage = buildingResult.outcome === "colapso" ? damageProgress(buildingResult, playhead) : 0;
    let y = 0;
    for (let i = 0; i < floors; i++) {
      const storey = storeys.current[i];
      if (!storey) continue;
      const delay = (0.55 * i) / floors;
      const crushed = smooth((damage - delay) / 0.45);
      const squash = 1 - (1 - CRUSHED_HEIGHT) * crushed;
      storey.scale.y = squash;
      storey.position.set(
        -widthM / 2 + (hash(i, 1) - 0.5) * 1.8 * crushed,
        y,
        (hash(i, 2) - 0.5) * 1.2 * crushed,
      );
      storey.rotation.set(0, (hash(i, 3) - 0.5) * 0.3 * crushed, (hash(i, 4) - 0.5) * 0.12 * crushed);
      y += FLOOR_HEIGHT_M * squash;
    }
  });

  return (
    <group ref={pivot}>
      {Array.from({ length: floors }, (_, i) => (
        <group key={i} ref={(el) => void (storeys.current[i] = el)}>
          <Storey width={widthM} />
        </group>
      ))}
      {onPiles &&
        [BUILDING_DEPTH / 2, -BUILDING_DEPTH / 2 + 0.6].map((z) =>
          [-1, 0, 1].map((side) => (
            <mesh
              key={`${z}-${side}`}
              position={[-widthM / 2 + side * (widthM / 2 - 0.6), -pileLength / 2, z]}
            >
              <cylinderGeometry args={[0.32, 0.32, pileLength, 12]} />
              <meshStandardMaterial color="#b9bec4" roughness={0.8} />
            </mesh>
          )),
        )}
    </group>
  );
}

/** Rubble thrown out by a collapse. */
function Debris() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(() => {
    if (!mesh.current) return;
    const { building, buildingResult, playhead } = useSim.getState();
    const { settle, shake } = frameState();
    const damage = buildingResult.outcome === "colapso" ? damageProgress(buildingResult, playhead) : 0;
    mesh.current.visible = damage > 0;
    if (damage === 0) return;
    const height = building.floors * FLOOR_HEIGHT_M;
    for (let i = 0; i < DEBRIS; i++) {
      const fall = THREE.MathUtils.clamp((damage - 0.4 * hash(i, 5)) / 0.6, 0, 1);
      const angle = hash(i, 6) * Math.PI * 2;
      const reach = fall * (0.6 + 2.6 * hash(i, 7));
      const startY = hash(i, 8) * height * 0.8;
      const size = fall > 0 ? 0.12 + 0.33 * hash(i, 9) : 0;
      dummy.position.set(
        buildingCenterX(building) + shake + Math.cos(angle) * (building.widthM / 2 + reach),
        (building.foundation === "pilotes" ? 0 : -settle) + size / 2 + startY * (1 - fall * fall),
        THREE.MathUtils.clamp(BUILDING_Z + Math.sin(angle) * (BUILDING_DEPTH / 2 + reach), -LENGTH / 2 + 0.4, LENGTH / 2 - 0.4),
      );
      dummy.rotation.set(hash(i, 10) * 6 * fall, hash(i, 11) * 6, hash(i, 12) * 6 * fall);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(i, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, DEBRIS]} frustumCulled={false} visible={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#8b9198" roughness={0.95} />
    </instancedMesh>
  );
}

const SPOTS: [number, number][] = [
  [3, 3.5],
  [7.5, 4.8],
  [11, 1.5],
  [5, -1.5],
  [9, -4],
  [-12, -3.6],
  [-8.5, -4.2],
];

function SandBoils() {
  const cones = useRef<(THREE.Mesh | null)[]>([]);
  const ejecta = useRef<THREE.InstancedMesh>(null);
  const clock = useRef(0);
  const matrix = useMemo(() => new THREE.Matrix4(), []);

  useFrame((_, delta) => {
    const { settle, boil, shake } = frameState();
    clock.current += delta;
    SPOTS.forEach(([x, z], s) => {
      const cone = cones.current[s];
      if (!cone) return;
      // Spots open progressively, so mild cases show fewer boils.
      const threshold = s / BOIL_SPOTS;
      const growth = THREE.MathUtils.clamp((boil - threshold * 0.8) / 0.2, 0, 1);
      cone.visible = growth > 0.01;
      cone.position.set(x + shake, -settle + 0.3 * growth, z);
      cone.scale.setScalar(growth);
      if (!ejecta.current) return;
      for (let p = 0; p < EJECTA_PER_SPOT; p++) {
        const index = s * EJECTA_PER_SPOT + p;
        const phase = (p * 0.61803) % 1;
        const age = (clock.current * 0.55 + phase) % 1;
        const height = growth * (1 + 2.5 * phase) * 4 * age * (1 - age);
        const angle = phase * 40;
        const spread = 0.15 + age * 0.7;
        const size = growth > 0.01 ? 0.09 : 0;
        matrix.makeScale(size, size, size);
        matrix.setPosition(
          x + shake + Math.cos(angle) * spread,
          -settle + 0.5 * growth + height,
          z + Math.sin(angle) * spread,
        );
        ejecta.current.setMatrixAt(index, matrix);
      }
    });
    if (ejecta.current) ejecta.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      {SPOTS.map(([x, z], s) => (
        <mesh key={`${x}-${z}`} ref={(el) => void (cones.current[s] = el)} visible={false}>
          <coneGeometry args={[1.5, 0.6, 12]} />
          <meshStandardMaterial color="#8e7a56" roughness={1} />
        </mesh>
      ))}
      <instancedMesh
        ref={ejecta}
        args={[undefined, undefined, BOIL_SPOTS * EJECTA_PER_SPOT]}
        frustumCulled={false}
      >
        <icosahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#7fa6bd" roughness={0.4} />
      </instancedMesh>
    </group>
  );
}

function Core() {
  const core = useRef<THREE.Mesh>(null);
  const height = COLUMN_DEPTH_M - 0.3;
  useFrame(() => {
    if (!core.current) return;
    const { settle, shake } = frameState();
    // The top follows the settling surface so the core never pokes out.
    const settled = Math.max(0.1, height - settle);
    core.current.scale.y = settled / height;
    core.current.position.set(shake * 0.8, -COLUMN_DEPTH_M + settled / 2, 0);
  });
  return (
    <mesh ref={core}>
      <boxGeometry args={[WIDTH - 0.9, height, LENGTH - 0.9]} />
      <meshStandardMaterial color="#33271b" roughness={1} />
    </mesh>
  );
}

function WaterTable() {
  const depth = useSim((s) => s.scenario.waterTableM);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!group.current) return;
    const { result, playhead } = useSim.getState();
    const cell = Math.min(result.cells - 1, Math.round(depth / result.dz));
    const drop = result.settlement[Math.floor(playhead) * result.cells + cell];
    group.current.position.y = -depth - drop * VERTICAL_EXAGGERATION;
  });
  return (
    <group ref={group} position={[0, -depth, 0]}>
      <mesh position={[0, 0, LENGTH / 2 + 0.05]}>
        <boxGeometry args={[WIDTH, 0.06, 0.06]} />
        <meshBasicMaterial color="#6cc0f5" />
      </mesh>
      <Label text="Freático" color="#7cc4f5" position={[-WIDTH / 2 - 3, 0, LENGTH / 2]} />
    </group>
  );
}

function createLabel(text: string, fill: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context) {
    context.font = "30px monospace";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = fill;
    context.fillText(text, 128, 32);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
  sprite.scale.set(8, 2, 1);
  return sprite;
}

function Label({ text, color: fill, position }: { text: string; color: string; position: [number, number, number] }) {
  const sprite = useMemo(() => createLabel(text, fill), [text, fill]);
  useEffect(
    () => () => {
      sprite.material.map?.dispose();
      sprite.material.dispose();
    },
    [sprite],
  );
  return <primitive object={sprite} position={position} />;
}

function DepthScale() {
  return (
    <group position={[WIDTH / 2 + 3.6, 0, LENGTH / 2]}>
      {[0, 5, 10, 15, 20].map((depth) => (
        <Label key={depth} text={`${depth} m`} color="#d6d3d1" position={[0, -depth, 0]} />
      ))}
    </group>
  );
}

export default function SoilScene() {
  const setBackend = useSim((s) => s.setBackend);
  return (
    <Canvas
      camera={{ position: [30, 12, 62], fov: 38 }}
      gl={async (props) => {
        const renderer = new THREE.WebGPURenderer({
          canvas: props.canvas as HTMLCanvasElement,
          antialias: true,
        });
        await renderer.init();
        const backend = renderer.backend as unknown as { isWebGPUBackend?: boolean };
        setBackend(backend.isWebGPUBackend ? "WebGPU" : "WebGL2");
        return renderer;
      }}
    >
      <color attach="background" args={["#0f0d0b"]} />
      <ambientLight intensity={1.1} />
      <directionalLight position={[18, 30, 25]} intensity={2.4} />
      <directionalLight position={[-20, 6, 10]} intensity={0.6} color="#9db8d6" />
      <Core />
      <Grains />
      <WaterTable />
      <Building />
      <Debris />
      <SandBoils />
      <DepthScale />
      <OrbitControls
        target={[0, -3, 0]}
        enablePan={false}
        minDistance={25}
        maxDistance={110}
        maxPolarAngle={Math.PI / 1.9}
      />
    </Canvas>
  );
}
