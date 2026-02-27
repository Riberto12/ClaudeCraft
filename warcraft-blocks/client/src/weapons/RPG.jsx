import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

export function RPG() {
  const group = useRef();
  const { camera } = useThree();

  const tubeMat = useMemo(
    () =>
      new THREE.MeshLambertMaterial({
        color: "#37474F",
        flatShading: true
      }),
    []
  );

  const warheadMat = useMemo(
    () =>
      new THREE.MeshLambertMaterial({
        color: "#FF5722",
        emissive: "#AA2A00",
        emissiveIntensity: 0.25,
        flatShading: true
      }),
    []
  );

  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.getElapsedTime();
    group.current.position.set(
      camera.position.x + 0.24,
      camera.position.y - 0.24 + Math.sin(t * 5.2) * 0.002,
      camera.position.z - 0.38
    );
    group.current.quaternion.copy(camera.quaternion);
  });

  return (
    <group ref={group}>
      <mesh material={tubeMat}>
        <boxGeometry args={[0.22, 0.15, 0.92]} />
      </mesh>
      <mesh material={warheadMat} position={[0, 0, 0.56]}>
        <boxGeometry args={[0.13, 0.13, 0.2]} />
      </mesh>
    </group>
  );
}