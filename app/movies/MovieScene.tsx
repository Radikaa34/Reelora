
"use client";

import { Suspense, useRef } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { TextureLoader } from "three";
import * as THREE from "three";

function MovieArtwork({ image }: { image: string }) {
  const groupRef = useRef<THREE.Group>(null);

  const proxyImage = `/api/movie-image?url=${encodeURIComponent(image)}`;
const texture = useLoader(TextureLoader, proxyImage);

  texture.colorSpace = THREE.SRGBColorSpace;

  useFrame((state, delta) => {
    if (!groupRef.current) return;

    // Smooth horizontal mouse movement
    groupRef.current.rotation.y = THREE.MathUtils.damp(
      groupRef.current.rotation.y,
      state.pointer.x * -0.08,
      4,
      delta
    );

    // Smooth vertical mouse movement
    groupRef.current.rotation.x = THREE.MathUtils.damp(
      groupRef.current.rotation.x,
      state.pointer.y * 0.04,
      4,
      delta
    );

    // Gentle floating animation
    groupRef.current.position.y =
      Math.sin(state.clock.elapsedTime * 0.5) * 0.06;
  });

  return (
    <group ref={groupRef}>
      <mesh>
        <planeGeometry args={[8, 4.5]} />
        <meshBasicMaterial
          map={texture}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export default function MovieScene({ image }: { image: string }) {
  return (
    <Canvas
      camera={{ position: [0, 0, 8], fov: 35 }}
      dpr={[1, 1.5]}
      gl={{ alpha: true, antialias: true }}
    >
      <Suspense fallback={null}>
        <MovieArtwork image={image} />
      </Suspense>
    </Canvas>
  );
}
