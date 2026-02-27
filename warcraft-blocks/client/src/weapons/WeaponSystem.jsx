import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Howl } from "howler";
import { useGameStore } from "../store/gameStore";
import { shootHitscan, updateTracers } from "./BulletManager";
import { AK47 } from "./AK47";
import { Sniper } from "./Sniper";
import { RPG } from "./RPG";

const FIRE_RATES = {
  AK47: 0.11,
  M4A1: 0.085,
  SNIPER: 1.2,
  RPG: 0.9,
  PISTOL: 0.24,
  KNIFE: 0.45
};

const RECOIL_PATTERNS = {
  AK47: [
    [0.004, 0.015],
    [-0.006, 0.018],
    [0.008, 0.02],
    [-0.01, 0.018]
  ],
  M4A1: [
    [0.002, 0.01],
    [-0.003, 0.012],
    [0.003, 0.012]
  ],
  SNIPER: [[0, 0.08]],
  RPG: [[0, 0.05]],
  PISTOL: [[0.003, 0.012]],
  KNIFE: [[0, 0]]
};

export function WeaponSystem() {
  const { camera, scene } = useThree();

  const activeWeapon = useGameStore((s) => s.loadout.activeWeapon);
  const ammoSet = useGameStore((s) => s.loadout.ammo);
  const remotePlayers = useGameStore((s) => s.remotePlayers);
  const player = useGameStore((s) => s.player);
  const spendAmmo = useGameStore((s) => s.spendAmmo);
  const reloadWeapon = useGameStore((s) => s.reloadWeapon);
  const setWeapon = useGameStore((s) => s.setWeapon);

  const [isFiring, setIsFiring] = useState(false);
  const [showHitMarker, setShowHitMarker] = useState(false);
  const [muzzleFlash, setMuzzleFlash] = useState(0);
  const [tracerVersion, setTracerVersion] = useState(0);
  const [impactFlash, setImpactFlash] = useState(null);

  const recoilIndex = useRef(0);
  const fireCooldown = useRef(0);

  const sounds = useMemo(
    () => ({
      rifle: new Howl({ src: ["/sounds/rifle.ogg"], volume: 0.45 }),
      sniper: new Howl({ src: ["/sounds/sniper.ogg"], volume: 0.5 }),
      rocket: new Howl({ src: ["/sounds/rocket.ogg"], volume: 0.5 }),
      reload: new Howl({ src: ["/sounds/reload.ogg"], volume: 0.3 }),
      hit: new Howl({ src: ["/sounds/hit.ogg"], volume: 0.35 })
    }),
    []
  );

  useEffect(() => {
    const down = (e) => {
      if (e.button === 0) setIsFiring(true);
    };
    const up = (e) => {
      if (e.button === 0) setIsFiring(false);
    };

    const key = (e) => {
      if (e.code === "KeyR") {
        reloadWeapon(activeWeapon);
        sounds.reload.play();
      }
      if (e.code === "Digit1") setWeapon("AK47");
      if (e.code === "Digit2") setWeapon("M4A1");
      if (e.code === "Digit3") setWeapon("SNIPER");
      if (e.code === "Digit4") setWeapon("RPG");
      if (e.code === "Digit5") setWeapon("PISTOL");
      if (e.code === "Digit6") setWeapon("KNIFE");
    };

    window.addEventListener("mousedown", down);
    window.addEventListener("mouseup", up);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("mousedown", down);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("keydown", key);
    };
  }, [activeWeapon, reloadWeapon, setWeapon, sounds.reload]);

  useFrame((_, dt) => {
    fireCooldown.current -= dt;

    updateTracers(dt);
    setTracerVersion((v) => v + 1);

    if (muzzleFlash > 0) {
      setMuzzleFlash((v) => Math.max(0, v - dt * 16));
    }

    if (!isFiring || fireCooldown.current > 0 || !player.alive) return;

    const ammo = ammoSet[activeWeapon];
    if (!ammo || ammo.current <= 0) return;

    const origin = new THREE.Vector3();
    camera.getWorldPosition(origin);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();

    const pattern = RECOIL_PATTERNS[activeWeapon] ?? RECOIL_PATTERNS.AK47;
    const kick = pattern[recoilIndex.current % pattern.length];
    recoilIndex.current++;
    camera.rotation.y -= kick[0];
    camera.rotation.x -= kick[1];

    const shot = shootHitscan({
      weapon: activeWeapon,
      origin,
      direction: dir,
      localPlayerId: player.id,
      remotePlayers,
      onTracer: () => {}
    });

    if (shot?.hit?.type === "player") {
      setShowHitMarker(true);
      setTimeout(() => setShowHitMarker(false), 90);
      sounds.hit.play();
    }

    if (shot?.point) {
      setImpactFlash({
        position: [shot.point.x, shot.point.y, shot.point.z],
        ttl: 0.08
      });
    }

    spendAmmo(activeWeapon, 1);
    fireCooldown.current = FIRE_RATES[activeWeapon] ?? 0.12;
    setMuzzleFlash(1);

    if (activeWeapon === "SNIPER") sounds.sniper.play();
    else if (activeWeapon === "RPG") sounds.rocket.play();
    else sounds.rifle.play();
  });

  useFrame((_, dt) => {
    if (!impactFlash) return;
    setImpactFlash((prev) => {
      if (!prev) return null;
      const ttl = prev.ttl - dt;
      if (ttl <= 0) return null;
      return { ...prev, ttl };
    });
  });

  const tracers = updateTracers(0);

  return (
    <>
      {activeWeapon === "AK47" || activeWeapon === "M4A1" || activeWeapon === "PISTOL" ? (
        <AK47 weapon={activeWeapon} />
      ) : null}
      {activeWeapon === "SNIPER" ? <Sniper /> : null}
      {activeWeapon === "RPG" ? <RPG /> : null}

      {muzzleFlash > 0 ? (
        <pointLight
          position={[
            camera.position.x + camera.getWorldDirection(new THREE.Vector3()).x * 0.9,
            camera.position.y + camera.getWorldDirection(new THREE.Vector3()).y * 0.9,
            camera.position.z + camera.getWorldDirection(new THREE.Vector3()).z * 0.9
          ]}
          intensity={2.8}
          distance={14}
          color="#ffffff"
        />
      ) : null}

      {tracers.map((t, i) => (
        <line key={`${i}:${tracerVersion}`}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={2}
              itemSize={3}
              array={new Float32Array([t.from.x, t.from.y, t.from.z, t.to.x, t.to.y, t.to.z])}
            />
          </bufferGeometry>
          <lineBasicMaterial color={t.color ?? "#ffffff"} transparent opacity={0.96} />
        </line>
      ))}

      {showHitMarker ? (
        <mesh
          position={[
            camera.position.x + camera.getWorldDirection(new THREE.Vector3()).x * 0.6,
            camera.position.y + camera.getWorldDirection(new THREE.Vector3()).y * 0.6,
            camera.position.z + camera.getWorldDirection(new THREE.Vector3()).z * 0.6
          ]}
          quaternion={camera.quaternion}
        >
          <ringGeometry args={[0.012, 0.017, 4]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.95} />
        </mesh>
      ) : null}

      {impactFlash ? (
        <mesh position={impactFlash.position}>
          <sphereGeometry args={[0.08, 8, 8]} />
          <meshBasicMaterial color="#ffe082" transparent opacity={0.7} />
        </mesh>
      ) : null}
    </>
  );
}