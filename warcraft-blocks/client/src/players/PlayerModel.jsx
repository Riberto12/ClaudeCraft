import { useMemo } from "react";
import * as THREE from "three";

export function PlayerModel({ team = "A" }) {
  const palette = useMemo(
    () => ({
      body: team === "A" ? "#42A5F5" : "#EF5350",
      armor: team === "A" ? "#1E88E5" : "#C62828",
      skin: "#D7A675"
    }),
    [team]
  );

  const bodyMat = useMemo(
    () =>
      new THREE.MeshLambertMaterial({
        color: palette.body,
        flatShading: true
      }),
    [palette.body]
  );

  const armorMat = useMemo(
    () =>
      new THREE.MeshLambertMaterial({
        color: palette.armor,
        flatShading: true
      }),
    [palette.armor]
  );

  const skinMat = useMemo(
    () =>
      new THREE.MeshLambertMaterial({
        color: palette.skin,
        flatShading: true
      }),
    [palette.skin]
  );

  return (
    <group>
      <mesh position={[0, 1.65, 0]} material={skinMat}>
        <boxGeometry args={[0.6, 0.6, 0.6]} />
      </mesh>

      <mesh position={[0, 1.05, 0]} material={bodyMat}>
        <boxGeometry args={[0.75, 0.9, 0.42]} />
      </mesh>

      <mesh position={[0, 1.25, 0]} material={armorMat}>
        <boxGeometry args={[0.8, 0.2, 0.45]} />
      </mesh>

      <mesh position={[-0.28, 1.03, 0]} material={bodyMat}>
        <boxGeometry args={[0.22, 0.82, 0.22]} />
      </mesh>
      <mesh position={[0.28, 1.03, 0]} material={bodyMat}>
        <boxGeometry args={[0.22, 0.82, 0.22]} />
      </mesh>

      <mesh position={[-0.18, 0.33, 0]} material={armorMat}>
        <boxGeometry args={[0.26, 0.7, 0.26]} />
      </mesh>
      <mesh position={[0.18, 0.33, 0]} material={armorMat}>
        <boxGeometry args={[0.26, 0.7, 0.26]} />
      </mesh>
    </group>
  );
}