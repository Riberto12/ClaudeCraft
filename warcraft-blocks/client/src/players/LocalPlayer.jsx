import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { PhysicsEngine } from "../engine/PhysicsEngine";
import { worldRuntime } from "../engine/World";
import { useGameStore } from "../store/gameStore";
import { socketManager } from "../network/SocketManager";

const KEYMAP = {
  forward: ["KeyW"],
  backward: ["KeyS"],
  left: ["KeyA"],
  right: ["KeyD"],
  jump: ["Space"],
  sprint: ["ShiftLeft", "ShiftRight"],
  crouch: ["ControlLeft", "ControlRight"]
};

const LOOK_SENSITIVITY = 0.0019;
const MAX_PITCH = 1.5;

function useInput() {
  const stateRef = useRef({
    forward: false,
    backward: false,
    left: false,
    right: false,
    jump: false,
    sprint: false,
    crouch: false
  });

  useEffect(() => {
    const down = (e) => {
      for (const [k, codes] of Object.entries(KEYMAP)) {
        if (codes.includes(e.code)) stateRef.current[k] = true;
      }
    };
    const up = (e) => {
      for (const [k, codes] of Object.entries(KEYMAP)) {
        if (codes.includes(e.code)) stateRef.current[k] = false;
      }
    };

    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);

    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  return stateRef;
}

export function LocalPlayer() {
  const { camera, gl } = useThree();
  const euler = useMemo(() => new THREE.Euler(0, 0, 0, "YXZ"), []);
  const physics = useRef(new PhysicsEngine());
  const inputRef = useInput();

  const pointerLockedRef = useRef(false);
  const lookDeltaRef = useRef({ x: 0, y: 0 });
  const rotationRef = useRef({ yaw: 0, pitch: 0 });

  const player = useGameStore((s) => s.player);
  const setPlayerPose = useGameStore((s) => s.setPlayerPose);
  const setMovementState = useGameStore((s) => s.setMovementState);

  useEffect(() => {
    rotationRef.current = {
      yaw: player.rotation.yaw,
      pitch: player.rotation.pitch
    };
  }, [player.rotation.pitch, player.rotation.yaw]);

  useEffect(() => {
    const canvas = gl.domElement;
    const requestLock = () => {
      if (document.pointerLockElement !== canvas) {
        canvas.requestPointerLock?.();
      }
    };

    const onMouseMove = (e) => {
      if (!pointerLockedRef.current) return;
      lookDeltaRef.current.x += e.movementX;
      lookDeltaRef.current.y += e.movementY;
    };

    const onPointerLockChange = () => {
      pointerLockedRef.current = document.pointerLockElement === canvas;
    };

    canvas.addEventListener("click", requestLock);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("pointerlockchange", onPointerLockChange);

    return () => {
      canvas.removeEventListener("click", requestLock);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
    };
  }, [gl]);

  useEffect(() => {
    camera.rotation.order = "YXZ";
  }, [camera]);

  useFrame((_, dt) => {
    if (!player.alive) return;

    const dx = lookDeltaRef.current.x;
    const dy = lookDeltaRef.current.y;
    if (dx !== 0 || dy !== 0) {
      lookDeltaRef.current.x = 0;
      lookDeltaRef.current.y = 0;

      const nextYaw = rotationRef.current.yaw - dx * LOOK_SENSITIVITY;
      const nextPitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, rotationRef.current.pitch - dy * LOOK_SENSITIVITY));
      rotationRef.current.yaw = nextYaw;
      rotationRef.current.pitch = nextPitch;
    }

    const activeRotation = {
      yaw: rotationRef.current.yaw,
      pitch: rotationRef.current.pitch
    };

    const input = inputRef.current;
    const playerWithRotation = {
      ...player,
      rotation: activeRotation
    };

    const result = physics.current.update(playerWithRotation, input, dt, worldRuntime);

    setMovementState({ sprint: input.sprint, crouch: input.crouch });
    setPlayerPose(result.position, activeRotation, result.velocity);

    euler.set(activeRotation.pitch, activeRotation.yaw, 0);
    camera.quaternion.setFromEuler(euler);
    camera.position.set(result.position.x, result.position.y + result.colliderHeight - 0.12, result.position.z);

    socketManager.sendMove(result.position, activeRotation, result.velocity);
  });

  return null;
}