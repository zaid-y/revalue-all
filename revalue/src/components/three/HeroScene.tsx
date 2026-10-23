"use client";

import { Environment, Float, Lightformer, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group, Mesh } from "three";

const GOLD = "#e4b028";
const GREEN = "#2fa84f";

// Frosted-glass material: cheap physical transmission instead of a full refraction pass,
// so the scene stays smooth on phones.
function Glass({ tint = "#ffffff" }: { tint?: string }) {
  return (
    <meshPhysicalMaterial
      color={tint}
      transmission={1}
      roughness={0.15}
      thickness={0.6}
      ior={1.45}
      clearcoat={1}
      clearcoatRoughness={0.1}
      envMapIntensity={1.2}
    />
  );
}

// The ReValue coin: gold disc with a raised check mark, the brand's "real value" sign.
function Coin({ still }: { still: boolean }) {
  const ref = useRef<Group>(null);
  useFrame((_, dt) => {
    if (!still && ref.current) ref.current.rotation.y += dt * 0.6;
  });
  return (
    <group ref={ref}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[1.05, 1.05, 0.2, 96]} />
        <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.3} emissive="#6b4700" emissiveIntensity={0.25} />
      </mesh>
      {[1, -1].map((side) => (
        <group key={side} position={[0, 0, 0.11 * side]} rotation={[0, side === 1 ? 0 : Math.PI, 0]}>
          <mesh position={[-0.26, -0.02, 0]} rotation={[0, 0, -Math.PI / 4]}>
            <boxGeometry args={[0.42, 0.13, 0.06]} />
            <meshStandardMaterial color="#124d1c" metalness={0.3} roughness={0.4} />
          </mesh>
          <mesh position={[0.12, 0.06, 0]} rotation={[0, 0, Math.PI / 3.6]}>
            <boxGeometry args={[0.75, 0.13, 0.06]} />
            <meshStandardMaterial color="#124d1c" metalness={0.3} roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// A glass ring that sweeps around the coin like the AI scanning a closet.
function ScanRing({ still }: { still: boolean }) {
  const ref = useRef<Mesh>(null);
  useFrame((state) => {
    if (still || !ref.current) return;
    const t = state.clock.elapsedTime;
    ref.current.rotation.x = Math.PI / 2.4 + Math.sin(t * 0.5) * 0.25;
    ref.current.rotation.z = t * 0.3;
  });
  return (
    <mesh ref={ref} rotation={[Math.PI / 2.4, 0, 0]}>
      <torusGeometry args={[1.75, 0.07, 32, 160]} />
      <Glass tint="#f3d57a" />
    </mesh>
  );
}

// Follows the pointer a little, so the scene feels like it has depth.
function Rig({ children, still }: { children: React.ReactNode; still: boolean }) {
  const ref = useRef<Group>(null);
  useFrame((state, dt) => {
    if (still || !ref.current) return;
    const k = 1 - Math.exp(-dt * 3);
    ref.current.rotation.y += (state.pointer.x * 0.35 - ref.current.rotation.y) * k;
    ref.current.rotation.x += (-state.pointer.y * 0.25 - ref.current.rotation.x) * k;
  });
  return <group ref={ref}>{children}</group>;
}

export default function HeroScene({ still = false, compact = false }: { still?: boolean; compact?: boolean }) {
  const speed = still ? 0 : 1.4;
  return (
    <Canvas
      camera={{ position: [0, 0, compact ? 7.4 : 6.6], fov: 38 }}
      dpr={[1, compact ? 1.5 : 2]}
      gl={{ antialias: true, alpha: true }}
      frameloop={still ? "demand" : "always"}
      aria-hidden="true"
    >
      <ambientLight intensity={0.5} />
      <directionalLight position={[3, 4, 5]} intensity={1.6} />
      <pointLight position={[-4, -2, 3]} intensity={18} color={GREEN} />

      <Rig still={still}>
        <Float speed={speed} rotationIntensity={0.2} floatIntensity={0.6}>
          <Coin still={still} />
          <ScanRing still={still} />
        </Float>

        {/* Glass "listings" floating around the coin, each with a price-badge dot */}
        <Float speed={speed} rotationIntensity={0.6} floatIntensity={1.2}>
          <group position={[-1.95, 1.05, -0.6]} rotation={[0.2, 0.5, -0.15]}>
            <RoundedBox args={[1.15, 1.45, 0.16]} radius={0.12} smoothness={4}>
              <Glass />
            </RoundedBox>
            <mesh position={[-0.28, -0.5, 0.11]}>
              <sphereGeometry args={[0.1, 24, 24]} />
              <meshStandardMaterial color={GREEN} emissive={GREEN} emissiveIntensity={0.6} />
            </mesh>
          </group>
        </Float>

        <Float speed={speed * 0.8} rotationIntensity={0.5} floatIntensity={1}>
          <group position={[1.95, -0.85, -0.3]} rotation={[-0.15, -0.55, 0.12]}>
            <RoundedBox args={[1.1, 1.35, 0.16]} radius={0.12} smoothness={4}>
              <Glass tint="#dfe8ff" />
            </RoundedBox>
            <mesh position={[-0.26, -0.46, 0.11]}>
              <sphereGeometry args={[0.1, 24, 24]} />
              <meshStandardMaterial color={GOLD} emissive={GOLD} emissiveIntensity={0.5} />
            </mesh>
          </group>
        </Float>

        {!compact && (
          <Float speed={speed * 1.2} rotationIntensity={1} floatIntensity={1.4}>
            <mesh position={[1.9, 1.55, -1.2]}>
              <icosahedronGeometry args={[0.38, 0]} />
              <Glass tint="#f3d57a" />
            </mesh>
            <mesh position={[-1.7, -1.6, -0.8]}>
              <sphereGeometry args={[0.28, 48, 48]} />
              <meshStandardMaterial color={GOLD} metalness={0.9} roughness={0.25} emissive="#6b4700" emissiveIntensity={0.3} />
            </mesh>
          </Float>
        )}
      </Rig>

      {/* Studio lighting built from shapes, so no environment map has to be downloaded */}
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={3} position={[0, 4, 4]} scale={[8, 2, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={1} position={[2, 1, 6]} scale={[5, 3, 1]} color="#fff1c9" />
        <Lightformer form="rect" intensity={2.5} position={[-5, 0, 2]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} color={GOLD} />
        <Lightformer form="rect" intensity={2} position={[5, -1, 2]} rotation-y={-Math.PI / 2} scale={[4, 6, 1]} color="#3b5bdb" />
        <Lightformer form="circle" intensity={2} position={[0, -4, 1]} scale={3} color={GREEN} />
      </Environment>
    </Canvas>
  );
}
