"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { CatmullRomCurve3, SphereGeometry, TubeGeometry, Vector3, type BufferGeometry, type Group, type Mesh } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { pointer } from "./pointer";
import StudioLight from "./StudioLight";

const ORANGE = "#f04812";

// Ribs: pushes each vertex in or out along its normal in stripes around the shape
// (`ring` = vertices per ring), then re-lights it so the grooves catch the light.
function ribbed(geo: BufferGeometry, ring: number, ribs: number, depth: number) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const angle = ((i % (ring + 1)) / ring) * Math.PI * 2;
    // Rounded ridges with narrow grooves between them.
    const d = depth * (Math.sqrt(Math.abs(Math.cos((angle * ribs) / 2))) - 0.5);
    pos.setXYZ(i, pos.getX(i) + nor.getX(i) * d, pos.getY(i) + nor.getY(i) * d, pos.getZ(i) + nor.getZ(i) * d);
  }
  geo.deleteAttribute("normal");
  geo.deleteAttribute("uv");
  // Join the seam so the light doesn't show a line along it.
  const merged = mergeVertices(geo);
  merged.computeVertexNormals();
  return merged;
}

function ribbedTube(points: Vector3[], radius: number, ribs: number, segments: number) {
  const ring = ribs * 6;
  const geo = new TubeGeometry(new CatmullRomCurve3(points, false, "catmullrom", 0.5), segments, radius, ring, false);
  return ribbed(geo, ring, ribs, radius * 0.06);
}

function ribbedSphere(radius: number, ribs: number) {
  const ring = ribs * 6;
  return ribbed(new SphereGeometry(radius, ring, 96), ring, ribs, radius * 0.05);
}

function Shapes({ still, compact }: { still: boolean; compact: boolean }) {
  const { width: w, height: h } = useThree((s) => s.viewport);
  const group = useRef<Group>(null);
  const ball = useRef<Mesh>(null);

  // Paths are in fractions of the hero (x: -1 left … 1 right, y: -1 bottom … 1 top),
  // shaped like the reference: down the left side, under the word, out to the right.
  const shapes = useMemo(() => {
    const at = (x: number, y: number, z: number) => new Vector3((x * w) / 2, (y * h) / 2, z);
    const ribs = compact ? 30 : 44;
    const main = ribbedTube(
      [at(-0.62, 1.35, -1), at(-0.8, 0.6, -0.6), at(-0.84, -0.1, -0.2), at(-0.6, -0.55, 0), at(-0.2, -0.62, -0.4), at(0.2, -0.42, -0.8), at(0.55, -0.12, -0.6), at(0.9, -0.05, -0.3), at(1.35, -0.15, -0.5)],
      h * (compact ? 0.06 : 0.075),
      ribs,
      compact ? 240 : 420,
    );
    const corner = compact
      ? null
      : ribbedTube([at(0.45, -1.4, -1.2), at(0.72, -0.85, -1), at(1.0, -0.72, -0.8), at(1.4, -0.85, -0.8)], h * 0.06, ribs, 160);
    const sphere = ribbedSphere(h * (compact ? 0.13 : 0.19), ribs);
    return { main, corner, sphere, ballAt: at(compact ? 0.7 : 0.74, compact ? 0.7 : 0.62, -1.4) };
  }, [w, h, compact]);

  useFrame((_, dt) => {
    if (still) return;
    const k = 1 - Math.exp(-dt * 2);
    if (group.current) {
      group.current.rotation.y += (pointer.x * 0.05 - group.current.rotation.y) * k;
      group.current.rotation.x += (-pointer.y * 0.04 - group.current.rotation.x) * k;
    }
    if (ball.current) ball.current.rotation.y += dt * 0.12;
  });

  const material = <meshPhysicalMaterial color={ORANGE} roughness={0.4} clearcoat={0.4} clearcoatRoughness={0.35} envMapIntensity={0.8} />;

  return (
    <group ref={group}>
      <mesh geometry={shapes.main}>{material}</mesh>
      {shapes.corner && <mesh geometry={shapes.corner}>{material}</mesh>}
      <mesh ref={ball} geometry={shapes.sphere} position={shapes.ballAt} rotation={[0.5, 0, -0.6]}>
        {material}
      </mesh>
    </group>
  );
}

// Back layer of the home hero: the orange ribbed tubes and ball behind the big word.
export default function HeroTube({ still = false, compact = false }: { still?: boolean; compact?: boolean }) {
  return (
    <Canvas
      camera={{ position: [0, 0, 10], fov: 35 }}
      dpr={[1, compact ? 1.5 : 2]}
      gl={{ antialias: true, alpha: true }}
      frameloop={still ? "demand" : "always"}
    >
      <StudioLight />
      <Shapes still={still} compact={compact} />
    </Canvas>
  );
}
