import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { PlayerModel } from "./PlayerModel";

export function RemotePlayer({ player }) {
  const ref = useRef();
  const target = useMemo(() => new THREE.Vector3(), []);
  const euler = useMemo(() => new THREE.Euler(0, 0, 0, "YXZ"), []);

  useFrame((_, dt) => {
    if (!ref.current || !player?.position) return;

    target.set(player.position.x, player.position.y, player.position.z);
    ref.current.position.lerp(target, Math.min(1, dt * 12));

    const yaw = player.rotation?.yaw ?? 0;
    euler.set(0, yaw, 0);
    ref.current.quaternion.slerp(new THREE.Quaternion().setFromEuler(euler), Math.min(1, dt * 14));
  });

  if (!player?.alive) return null;

  return (
    <group ref={ref} position={[player.position?.x ?? 0, player.position?.y ?? 0, player.position?.z ?? 0]}>
      <PlayerModel team={player.team ?? "A"} />
    </group>
  );
}