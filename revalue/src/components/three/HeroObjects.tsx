"use client";

import { Center, Float, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useMemo, useRef, type ReactNode } from "react";
import { Box3, Vector3, type Group } from "three";
import { pointer } from "./pointer";
import StudioLight from "./StudioLight";

// Sneakers, headphones, books and a phone, modelled in Blender for the pitch site.
const MODEL = "/models/revalue-objects.glb";

type Spot = { x: number; y: number; z?: number; size: number; rotation: [number, number, number] };

// One object from the model file, scaled to `size` (fraction of the hero height).
function Item({ name, spot, speed }: { name: string; spot: Spot; speed: number }) {
  const { scene } = useGLTF(MODEL, false);
  const { width: w, height: h } = useThree((s) => s.viewport);
  const object = useMemo(() => {
    const copy = scene.getObjectByName(name)!.clone(true);
    copy.position.set(0, 0, 0);
    copy.updateMatrixWorld(true);
    const size = new Box3().setFromObject(copy).getSize(new Vector3());
    copy.scale.multiplyScalar((spot.size * h) / Math.max(size.x, size.y, size.z));
    return copy;
  }, [scene, name, spot.size, h]);

  return (
    <Float speed={speed} rotationIntensity={0.6} floatIntensity={0.9}>
      <group position={[(spot.x * w) / 2, (spot.y * h) / 2, spot.z ?? 0]} rotation={spot.rotation}>
        <Center>
          <primitive object={object} />
        </Center>
      </group>
    </Float>
  );
}

// The ReValue coin: gold disc with a raised check mark on both faces.
function Coin({ spot, speed, still }: { spot: Spot; speed: number; still: boolean }) {
  const { width: w, height: h } = useThree((s) => s.viewport);
  const spin = useRef<Group>(null);
  useFrame((_, dt) => {
    if (!still && spin.current) spin.current.rotation.y += dt * 0.7;
  });
  const r = (spot.size * h) / 2;
  return (
    <Float speed={speed} rotationIntensity={0.4} floatIntensity={0.9}>
      <group position={[(spot.x * w) / 2, (spot.y * h) / 2, spot.z ?? 0]} rotation={spot.rotation}>
        <group ref={spin}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[r, r, r * 0.22, 96]} />
            <meshStandardMaterial color="#f5b82e" metalness={0.45} roughness={0.32} />
          </mesh>
          {[1, -1].map((side) => (
            <group key={side} position={[0, 0, r * 0.12 * side]} rotation={[0, side === 1 ? 0 : Math.PI, 0]} scale={r}>
              <mesh position={[-0.25, -0.02, 0]} rotation={[0, 0, -Math.PI / 4]}>
                <boxGeometry args={[0.4, 0.13, 0.08]} />
                <meshStandardMaterial color="#111111" roughness={0.4} />
              </mesh>
              <mesh position={[0.12, 0.06, 0]} rotation={[0, 0, Math.PI / 3.6]}>
                <boxGeometry args={[0.72, 0.13, 0.08]} />
                <meshStandardMaterial color="#111111" roughness={0.4} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </Float>
  );
}

// Tilts the whole layer a little toward the mouse.
function Rig({ still, children }: { still: boolean; children: ReactNode }) {
  const ref = useRef<Group>(null);
  useFrame((_, dt) => {
    if (still || !ref.current) return;
    const k = 1 - Math.exp(-dt * 3);
    ref.current.rotation.y += (pointer.x * 0.22 - ref.current.rotation.y) * k;
    ref.current.rotation.x += (-pointer.y * 0.14 - ref.current.rotation.x) * k;
  });
  return <group ref={ref}>{children}</group>;
}

// Where each object floats, in fractions of the hero (x: -1 left … 1 right, y: -1 bottom … 1 top).
// They sit around the edges of the big word and stay clear of the tagline and buttons below it.
const WIDE: Record<string, Spot> = {
  headphones: { x: -0.66, y: 0.4, size: 0.24, rotation: [0.35, 0.7, -0.35] },
  phone: { x: -0.9, y: -0.2, z: 0.6, size: 0.2, rotation: [0.15, -0.55, 0.3] },
  books: { x: 0.8, y: 0.02, size: 0.19, rotation: [0.45, -0.7, 0.12] },
  sneakers: { x: 0.62, y: 0.62, z: -0.4, size: 0.24, rotation: [0.25, -0.9, 0.08] },
  coin: { x: -0.56, y: -0.8, z: 0.4, size: 0.13, rotation: [0.25, 0.6, 0] },
};

const NARROW: Record<string, Spot> = {
  headphones: { x: -0.6, y: 0.62, size: 0.15, rotation: [0.35, 0.7, -0.35] },
  phone: { x: 0.62, y: 0.6, size: 0.14, rotation: [0.15, -0.55, 0.3] },
  books: { x: 0.55, y: -0.8, size: 0.12, rotation: [0.45, -0.7, 0.12] },
  coin: { x: -0.62, y: -0.1, size: 0.1, rotation: [0.25, 0.6, 0] },
};

// Front layer of the home hero: objects floating in front of the big word.
export default function HeroObjects({ still = false, compact = false }: { still?: boolean; compact?: boolean }) {
  const spots = compact ? NARROW : WIDE;
  const speed = still ? 0 : 1.2;
  return (
    <Canvas
      camera={{ position: [0, 0, 10], fov: 35 }}
      dpr={[1, compact ? 1.5 : 2]}
      gl={{ antialias: true, alpha: true }}
      frameloop={still ? "demand" : "always"}
      // The objects float over the hero buttons: let clicks pass through to them.
      style={{ pointerEvents: "none" }}
    >
      <StudioLight />
      <Rig still={still}>
        <Suspense fallback={null}>
          {(["headphones", "phone", "books", "sneakers"] as const).map(
            (name, i) => spots[name] && <Item key={name} name={name} spot={spots[name]} speed={speed * (0.8 + i * 0.15)} />,
          )}
        </Suspense>
        <Coin spot={spots.coin} speed={speed} still={still} />
      </Rig>
    </Canvas>
  );
}

useGLTF.preload(MODEL, false);
