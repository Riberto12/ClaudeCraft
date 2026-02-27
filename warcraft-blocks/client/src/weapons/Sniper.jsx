import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

export function Sniper() {
  const group = useRef();
  const { camera } = useThree();
  const [zoom, setZoom] = useState(false);

  const bodyMat = useMemo(
    () =>
      new THREE.MeshLambertMaterial({
        color: "#455A64",
        flatShading: true
      }),
    []
  );

  useEffect(() => {
    const down = (e) => {
      if (e.button === 2) setZoom(true);
    };
    const up = (e) => {
      if (e.button === 2) setZoom(false);
    };
    window.addEventListener("mousedown", down);
    window.addEventListener("mouseup", up);
    return () => {
      window.removeEventListener("mousedown", down);
      window.removeEventListener("mouseup", up);
    };
  }, []);

  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.getElapsedTime();

    camera.fov += ((zoom ? 18 : 80) - camera.fov) * 0.18;
    camera.updateProjectionMatrix();

    group.current.position.set(
      camera.position.x + 0.18,
      camera.position.y - 0.18 + Math.sin(t * 6) * 0.0015,
      camera.position.z - 0.42
    );
    group.current.quaternion.copy(camera.quaternion);
  });

  return (
    <group ref={group}>
      <mesh material={bodyMat}>
        <boxGeometry args={[0.2, 0.09, 0.95]} />
      </mesh>
      <mesh material={bodyMat} position={[0, 0.07, 0.1]}>
        <boxGeometry args={[0.08, 0.08, 0.42]} />
      </mesh>
    </group>
  );
}