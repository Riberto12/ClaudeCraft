import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";

export function AK47({ weapon = "AK47" }) {
  const group = useRef();
  const { camera } = useThree();

  const palette = useMemo(() => {
    if (weapon === "M4A1") {
      return {
        body: "#455A64",
        accent: "#90A4AE",
        grip: "#263238",
        metal: "#B0BEC5"
      };
    }
    if (weapon === "PISTOL") {
      return {
        body: "#37474F",
        accent: "#90A4AE",
        grip: "#1C2428",
        metal: "#CFD8DC"
      };
    }
    return {
      body: "#5D4037",
      accent: "#8D6E63",
      grip: "#2F2723",
      metal: "#D7CCC8"
    };
  }, [weapon]);

  const mats = useMemo(
    () => ({
      body: new THREE.MeshStandardMaterial({
        color: palette.body,
        roughness: 0.7,
        metalness: 0.16,
        flatShading: true
      }),
      accent: new THREE.MeshStandardMaterial({
        color: palette.accent,
        roughness: 0.62,
        metalness: 0.2,
        flatShading: true
      }),
      grip: new THREE.MeshStandardMaterial({
        color: palette.grip,
        roughness: 0.9,
        metalness: 0.06,
        flatShading: true
      }),
      metal: new THREE.MeshStandardMaterial({
        color: palette.metal,
        roughness: 0.42,
        metalness: 0.45,
        flatShading: true
      })
    }),
    [palette]
  );

  useFrame(({ clock }) => {
    if (!group.current) return;
    const t = clock.getElapsedTime();
    const sway = Math.sin(t * 7.2) * 0.004;
    const bob = Math.cos(t * 4.8) * 0.0025;

    group.current.position.set(camera.position.x + 0.2 + sway, camera.position.y - 0.24 + bob, camera.position.z - 0.34);
    group.current.quaternion.copy(camera.quaternion);
    group.current.rotateY(0.02);
    group.current.rotateX(-0.01);
  });

  return (
    <group ref={group}>
      <mesh material={mats.body} position={[0, 0, 0]}>
        <boxGeometry args={[0.34, 0.11, 0.82]} />
      </mesh>

      <mesh material={mats.grip} position={[0.13, -0.11, -0.08]} rotation={[0.22, 0, 0]}>
        <boxGeometry args={[0.12, 0.24, 0.16]} />
      </mesh>

      <mesh material={mats.accent} position={[-0.1, -0.07, -0.12]}>
        <boxGeometry args={[0.14, 0.1, 0.22]} />
      </mesh>

      <mesh material={mats.metal} position={[0, 0.07, 0.37]}>
        <boxGeometry args={[0.05, 0.05, 0.48]} />
      </mesh>

      <mesh material={mats.metal} position={[0, 0.1, 0.05]}>
        <boxGeometry args={[0.07, 0.05, 0.26]} />
      </mesh>

      <mesh material={mats.accent} position={[-0.02, -0.03, 0.08]}>
        <boxGeometry args={[0.09, 0.08, 0.36]} />
      </mesh>
    </group>
  );
}