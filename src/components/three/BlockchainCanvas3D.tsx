/* ------------------------------------------------------------------ */
/*  BlockchainCanvas3D — interactive spatial ledger                   */
/*  Glowing sealed blocks on a helix, energy-link splines, mempool    */
/*  sphere, vote particle flights, click-to-inspect camera rig.       */
/* ------------------------------------------------------------------ */

import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { Edges, Grid, Html, Line, OrbitControls, Stars } from "@react-three/drei";
import {
  type Block,
  blockPosition,
  mempoolPosition,
  voterNodePosition,
} from "../../lib/chain";
import { shortHash } from "../../lib/crypto";
import { useChainStore } from "../../store/chainStore";

/* ---------------- glow sprite texture cache ---------------- */
const texCache = new Map<string, THREE.Texture>();
function glowTexture(hex: string): THREE.Texture {
  const cached = texCache.get(hex);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const toRGBA = (a: number) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  };
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, toRGBA(0.85));
  grad.addColorStop(0.28, toRGBA(0.32));
  grad.addColorStop(1, toRGBA(0));
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  texCache.set(hex, tex);
  return tex;
}

function GlowSprite({
  color,
  scale,
  opacity = 0.8,
}: {
  color: string;
  scale: number;
  opacity?: number;
}) {
  return (
    <sprite scale={scale}>
      <spriteMaterial
        map={glowTexture(color)}
        transparent
        opacity={opacity}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </sprite>
  );
}

/* ---------------- individual sealed block ---------------- */
function BlockNode({
  block,
  isHead,
  isSelected,
}: {
  block: Block;
  isHead: boolean;
  isSelected: boolean;
}) {
  const selectBlock = useChainStore((s) => s.selectBlock);
  const [hovered, setHovered] = useState(false);
  const group = useRef<THREE.Group>(null);
  const core = useRef<THREE.Mesh>(null);

  const pos = blockPosition(block.index);
  const isGenesis = block.index === 0;
  const tint = isGenesis ? "#39e2cf" : "#f5b04c";
  const coreTint = isGenesis ? "#9ff5ea" : "#ffd27f";

  useFrame((state, dt) => {
    if (!group.current) return;
    const target = (hovered ? 1.14 : 1) * (isHead ? 1.08 : 1);
    const s = group.current.scale;
    const k = Math.min(1, dt * 7);
    const next = s.x + (target - s.x) * k;
    s.setScalar(Math.max(0.02, next));
    group.current.rotation.y += dt * (isHead ? 0.35 : 0.12);
    if (core.current) {
      const pulse = 1.6 + Math.sin(state.clock.elapsedTime * 2.2 + block.index) * 0.5;
      (core.current.material as THREE.MeshBasicMaterial).opacity =
        0.55 + Math.sin(state.clock.elapsedTime * 3 + block.index * 0.7) * 0.2;
      core.current.scale.setScalar(0.82 + pulse * 0.04);
    }
  });

  return (
    <group position={pos}>
      <group
        ref={group}
        scale={0.02}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          selectBlock(block.index);
        }}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "";
        }}
      >
        {/* translucent shell */}
        <mesh>
          <boxGeometry args={[2, 2, 2]} />
          <meshPhysicalMaterial
            color={tint}
            emissive={tint}
            emissiveIntensity={isHead ? 0.35 : 0.12}
            transparent
            opacity={hovered || isSelected ? 0.26 : 0.15}
            roughness={0.18}
            metalness={0.25}
            side={THREE.DoubleSide}
          />
          <Edges threshold={20} color={hovered || isSelected ? "#ffe9bd" : tint} />
        </mesh>

        {/* molten core — one per sealed vote batch */}
        <mesh ref={core}>
          <boxGeometry args={[0.9, 0.9, 0.9]} />
          <meshBasicMaterial color={coreTint} transparent opacity={0.7} toneMapped={false} />
        </mesh>

        <GlowSprite color={tint} scale={isHead ? 7.5 : 5.5} opacity={isHead ? 0.5 : 0.3} />

        {isSelected && (
          <mesh>
            <boxGeometry args={[2.7, 2.7, 2.7]} />
            <meshBasicMaterial color="#39e2cf" wireframe transparent opacity={0.4} toneMapped={false} />
          </mesh>
        )}

        {isHead && (
          <mesh position={[0, 3.4, 0]}>
            <cylinderGeometry args={[0.4, 1.05, 5.6, 20, 1, true]} />
            <meshBasicMaterial
              color="#f5b04c"
              transparent
              opacity={0.1}
              blending={THREE.AdditiveBlending}
              side={THREE.DoubleSide}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        )}
      </group>

      <Html position={[0, -1.9, 0]} center distanceFactor={26} zIndexRange={[30, 0]}>
        <div className={`block-tag ${isGenesis ? "teal" : ""}`}>
          #{block.index} · {block.txs.length} tx
        </div>
      </Html>
    </group>
  );
}

/* ---------------- energy links between blocks ---------------- */
function ChainLinks({ from, to }: { from: number; to: number }) {
  const segments = useMemo(() => {
    const segs: [number, number, number][][] = [];
    for (let k = from + 1; k <= to; k++) {
      const pts: [number, number, number][] = [];
      for (let j = 0; j <= 8; j++) pts.push(blockPosition(k - 1 + j / 8));
      segs.push(pts);
    }
    return segs;
  }, [from, to]);

  return (
    <group>
      {segments.map((pts, i) => (
        <group key={from + i}>
          <Line points={pts} color="#39e2cf" lineWidth={1.4} transparent opacity={0.5} />
          <Line points={pts} color="#9ff5ea" lineWidth={0.5} transparent opacity={0.28} />
        </group>
      ))}
    </group>
  );
}

/* ---------------- ambient pulses travelling the chain ---------------- */
function ChainPulses({ from, to }: { from: number; to: number }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const span = Math.max(1, to - from);
  useFrame((state) => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      const u = from + ((state.clock.elapsedTime * 0.22 + i / 4) % 1) * span;
      const p = blockPosition(u);
      m.position.set(p[0], p[1], p[2]);
    });
  });
  return (
    <group>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} ref={(el) => (refs.current[i] = el)}>
          <sphereGeometry args={[0.13, 12, 12]} />
          <meshBasicMaterial color="#9ff5ea" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- mempool sphere ---------------- */
function MempoolNode() {
  const head = useChainStore((s) => s.chain.length - 1);
  const pending = useChainStore((s) => s.mempool.length);
  const group = useRef<THREE.Group>(null);
  const wire = useRef<THREE.Mesh>(null);

  const dotPositions = useMemo(() => {
    const n = Math.min(140, Math.max(14, pending * 9));
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 0.35 + Math.random() * 1.0;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      arr[i * 3] = r * Math.sin(ph) * Math.cos(th);
      arr[i * 3 + 1] = r * Math.cos(ph);
      arr[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    return arr;
  }, [pending]);

  useFrame((state, dt) => {
    if (!group.current) return;
    const p = mempoolPosition(Math.max(0, head));
    group.current.position.set(p[0], p[1] + Math.sin(state.clock.elapsedTime * 1.4) * 0.25, p[2]);
    if (wire.current) {
      wire.current.rotation.y += dt * 0.5;
      wire.current.rotation.x += dt * 0.18;
    }
  });

  return (
    <group ref={group}>
      <mesh ref={wire}>
        <icosahedronGeometry args={[1.55, 1]} />
        <meshBasicMaterial color="#39e2cf" wireframe transparent opacity={0.32} toneMapped={false} />
      </mesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[dotPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          color="#ffd27f"
          size={0.09}
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
      <GlowSprite color="#39e2cf" scale={6.5} opacity={0.35} />
      <Html position={[0, 2.5, 0]} center distanceFactor={26} zIndexRange={[30, 0]}>
        <div className="block-tag teal">MEMPOOL · {pending} pending</div>
      </Html>
    </group>
  );
}

/* ---------------- voter origin node ---------------- */
function VoterNode() {
  const wallet = useChainStore((s) => s.wallet);
  const head = useChainStore((s) => s.chain.length - 1);
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);

  useFrame((state, dt) => {
    if (!group.current || !wallet) return;
    const p = voterNodePosition(Math.max(0, head));
    group.current.position.set(p[0], p[1] + Math.sin(state.clock.elapsedTime * 1.8) * 0.3, p[2]);
    if (ring.current) ring.current.rotation.z += dt * 0.9;
  });

  if (!wallet) return null;
  return (
    <group ref={group}>
      <mesh>
        <octahedronGeometry args={[0.52, 0]} />
        <meshBasicMaterial color="#39e2cf" toneMapped={false} transparent opacity={0.9} />
        <Edges color="#9ff5ea" />
      </mesh>
      <mesh ref={ring} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[1.05, 0.025, 8, 48]} />
        <meshBasicMaterial color="#39e2cf" transparent opacity={0.5} toneMapped={false} />
      </mesh>
      <GlowSprite color="#39e2cf" scale={4} opacity={0.4} />
      <Html position={[0, 1.5, 0]} center distanceFactor={26} zIndexRange={[30, 0]}>
        <div className="block-tag neutral">YOU · {shortHash(wallet.address, 6, 4)}</div>
      </Html>
    </group>
  );
}

/* ---------------- vote particle flights ---------------- */
function FlightOrb({ id, from, to, t0, dur }: { id: number; from: [number, number, number]; to: [number, number, number]; t0: number; dur: number }) {
  const ref = useRef<THREE.Group>(null);
  const done = useRef(false);
  const isUser = dur < 2000;
  const color = isUser ? "#f5b04c" : "#39e2cf";
  const mid = useMemo<[number, number, number]>(
    () => [
      (from[0] + to[0]) / 2,
      Math.max(from[1], to[1]) + 3.2,
      (from[2] + to[2]) / 2 + 1.5,
    ],
    [from, to]
  );

  useFrame(() => {
    if (!ref.current) return;
    const p = Math.min(1, (performance.now() - t0) / dur);
    const a = new THREE.Vector3(...from);
    const m = new THREE.Vector3(...mid);
    const b = new THREE.Vector3(...to);
    const v = new THREE.Vector3();
    v.copy(a).multiplyScalar((1 - p) * (1 - p));
    v.addScaledVector(m, 2 * (1 - p) * p);
    v.addScaledVector(b, p * p);
    ref.current.position.copy(v);
    const sc = isUser ? 1.25 : 0.85;
    ref.current.scale.setScalar(sc * (p > 0.85 ? 1 - (p - 0.85) * 5 : 1));
    if (p >= 1 && !done.current) {
      done.current = true;
      useChainStore.getState().removeFlight(id);
    }
  });

  return (
    <group ref={ref}>
      <mesh>
        <sphereGeometry args={[0.14, 12, 12]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <GlowSprite color={color} scale={isUser ? 2.6 : 1.8} opacity={0.85} />
    </group>
  );
}

/* ---------------- mining shockwave ---------------- */
function MineFlash() {
  const lastMined = useChainStore((s) => s.lastMined);
  const ref = useRef<THREE.Mesh>(null);

  useFrame(() => {
    if (!ref.current || !lastMined) return;
    const el = (Date.now() - lastMined.id) / 1300;
    if (el > 1) {
      ref.current.visible = false;
      return;
    }
    ref.current.visible = true;
    ref.current.position.set(...blockPosition(lastMined.index));
    ref.current.scale.setScalar(1 + el * 5.5);
    (ref.current.material as THREE.MeshBasicMaterial).opacity = (1 - el) * 0.75;
  });

  return (
    <mesh ref={ref} visible={false} rotation={[0, 0, Math.PI / 2]}>
      <torusGeometry args={[1.5, 0.06, 10, 56]} />
      <meshBasicMaterial color="#ffd27f" transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/* ---------------- camera rig ---------------- */
function CameraRig() {
  const selected = useChainStore((s) => s.selectedBlockIndex);
  const head = useChainStore((s) => s.chain.length - 1);
  const controls = useThree((s) => s.controls) as unknown as {
    target: THREE.Vector3;
  } | null;
  const camera = useThree((s) => s.camera);
  const tmpT = useMemo(() => new THREE.Vector3(), []);
  const tmpC = useMemo(() => new THREE.Vector3(), []);
  const offFocus = useMemo(() => new THREE.Vector3(7.5, 4.2, 11), []);
  const offFree = useMemo(() => new THREE.Vector3(-13, 7.5, 19), []);

  useFrame((_, dt) => {
    if (!controls) return;
    const k = 1 - Math.pow(0.002, dt);
    if (selected != null) {
      tmpT.set(...blockPosition(selected));
      controls.target.lerp(tmpT, k);
      tmpC.copy(tmpT).add(offFocus);
      camera.position.lerp(tmpC, k * 0.85);
    } else {
      tmpT.set(...blockPosition(Math.max(0, head - 4)));
      controls.target.lerp(tmpT, k * 0.45);
      tmpC.copy(controls.target).add(offFree);
      camera.position.lerp(tmpC, k * 0.1);
    }
  });
  return null;
}

/* ---------------- scene root ---------------- */
function Scene() {
  const chain = useChainStore((s) => s.chain);
  const flights = useChainStore((s) => s.flights);
  const selectedBlockIndex = useChainStore((s) => s.selectedBlockIndex);
  const head = Math.max(0, chain.length - 1);
  const from = Math.max(0, head - 24);
  const visible = chain.slice(from);

  return (
    <>
      <hemisphereLight args={["#1d3349", "#05070c", 0.7]} />
      <ambientLight intensity={0.25} />
      <pointLight position={[-14, 16, -20]} intensity={1.4} distance={140} color="#39e2cf" />
      <pointLight
        position={blockPosition(head)}
        intensity={2.2}
        distance={46}
        color="#f5b04c"
      />

      <Stars radius={150} depth={60} count={2600} factor={3.2} saturation={0} fade speed={0.5} />

      <Grid
        position={[head * 3.3, -9.5, 0]}
        args={[10, 10]}
        infiniteGrid
        cellSize={2.2}
        sectionSize={11}
        cellColor="#0d2033"
        sectionColor="#16395a"
        fadeDistance={95}
        fadeStrength={2.2}
      />

      <ChainLinks from={from} to={head} />
      <ChainPulses from={from} to={head} />

      {visible.map((b) => (
        <BlockNode
          key={b.index}
          block={b}
          isHead={b.index === head}
          isSelected={selectedBlockIndex === b.index}
        />
      ))}

      <MempoolNode />
      <VoterNode />
      <MineFlash />

      {flights.map((f) => (
        <FlightOrb key={f.id} {...f} />
      ))}

      <CameraRig />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={5}
        maxDistance={80}
        maxPolarAngle={Math.PI * 0.88}
      />
    </>
  );
}

/* ---------------- exported canvas ---------------- */
export default function BlockchainCanvas3D() {
  const selectBlock = useChainStore((s) => s.selectBlock);
  return (
    <Canvas
      camera={{ position: [-12, 8, 20], fov: 50, near: 0.1, far: 400 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true }}
      onPointerMissed={() => selectBlock(null)}
    >
      <color attach="background" args={["#060b12"]} />
      <fog attach="fog" args={["#060b12", 34, 120]} />
      <Scene />
    </Canvas>
  );
}
