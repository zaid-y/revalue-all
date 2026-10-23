"use client";

import { Environment, Lightformer } from "@react-three/drei";

// Soft warm studio lighting built from shapes, so no environment map is downloaded.
export default function StudioLight() {
  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[-4, 6, 6]} intensity={2.2} />
      <directionalLight position={[5, -2, 4]} intensity={0.6} color="#ffd9c2" />
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={3} position={[0, 5, 5]} scale={[10, 3, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={1.5} position={[-6, 1, 3]} rotation-y={Math.PI / 2} scale={[5, 6, 1]} color="#fff3e0" />
        <Lightformer form="rect" intensity={1.2} position={[6, -1, 3]} rotation-y={-Math.PI / 2} scale={[5, 6, 1]} color="#ffe2cc" />
        <Lightformer form="circle" intensity={1} position={[0, -5, 2]} scale={4} color="#ffd2b8" />
      </Environment>
    </>
  );
}
