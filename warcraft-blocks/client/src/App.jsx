import { Suspense, useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Sky, Stars } from "@react-three/drei";
import { World } from "./engine/World";
import { LocalPlayer } from "./players/LocalPlayer";
import { RemotePlayer } from "./players/RemotePlayer";
import { WeaponSystem } from "./weapons/WeaponSystem";
import { HUD } from "./ui/HUD";
import { MainMenu } from "./ui/MainMenu";
import { DeathScreen } from "./ui/DeathScreen";
import { Scoreboard } from "./ui/Scoreboard";
import { socketManager } from "./network/SocketManager";
import { useGameStore } from "./store/gameStore";

function Scene({ inMatch }) {
  const remotePlayers = useGameStore((s) => s.remotePlayers);

  return (
    <>
      <ambientLight intensity={0.52} color="#d9ecff" />
      <hemisphereLight args={["#c7ecff", "#314123", 0.42]} />
      <directionalLight position={[120, 180, 80]} intensity={1.45} castShadow color="#fff7df" />
      <directionalLight position={[-80, 90, -120]} intensity={0.28} color="#89a9ff" />
      <Sky sunPosition={[90, 145, 30]} turbidity={7.2} rayleigh={0.95} mieCoefficient={0.02} mieDirectionalG={0.82} />
      <Stars radius={260} depth={90} count={5200} factor={4} fade speed={0.18} saturation={0} />
      <fog attach="fog" args={["#87a9bf", 95, 360]} />

      <Suspense fallback={null}>
        <World />
        {inMatch && <LocalPlayer />}
        {Object.entries(remotePlayers).map(([id, p]) => (
          <RemotePlayer key={id} id={id} player={p} />
        ))}
      </Suspense>

      {inMatch && <WeaponSystem />}
    </>
  );
}

export default function App() {
  const [inMatch, setInMatch] = useState(false);
  const [menuOpen, setMenuOpen] = useState(true);

  const setPlayerIdentity = useGameStore((s) => s.setPlayerIdentity);
  const upsertRemotePlayer = useGameStore((s) => s.upsertRemotePlayer);
  const removeRemotePlayer = useGameStore((s) => s.removeRemotePlayer);
  const pushKillFeed = useGameStore((s) => s.pushKillFeed);
  const addTeamScore = useGameStore((s) => s.addTeamScore);
  const setObjectiveOwner = useGameStore((s) => s.setObjectiveOwner);
  const appendChatMessage = useGameStore((s) => s.appendChatMessage);
  const applyDamage = useGameStore((s) => s.applyDamage);
  const respawnPlayer = useGameStore((s) => s.respawnPlayer);
  const setRespawnAt = useGameStore((s) => s.setRespawnAt);
  const setMatchMode = useGameStore((s) => s.setMatchMode);
  const setPlayerPose = useGameStore((s) => s.setPlayerPose);

  useEffect(() => {
    socketManager.connectNativeWebSocket();

    const unsub = [
      socketManager.on("join_ack", (data) => {
        setPlayerIdentity({ id: data.player_id, name: data.name ?? "Operador", team: data.team });
        setMatchMode(data.mode ?? "TEAM_DEATHMATCH");

        const spawn = data?.spawn ?? { x: 8, y: 90, z: 8 };
        setPlayerPose(
          { x: Number(spawn.x ?? 8), y: Number(spawn.y ?? 90), z: Number(spawn.z ?? 8) },
          { yaw: 0, pitch: 0 },
          { x: 0, y: 0, z: 0 }
        );

        setInMatch(true);
        setMenuOpen(false);
      }),
      socketManager.on("player_joined", (data) => {
        upsertRemotePlayer(data.player_id, {
          id: data.player_id,
          name: data.name,
          team: data.team,
          position: { x: 0, y: 90, z: 0 },
          rotation: { yaw: 0, pitch: 0 }
        });
      }),
      socketManager.on("player_left", (data) => removeRemotePlayer(data.player_id)),
      socketManager.on("game_state", (data) => {
        if (!data?.players) return;
        for (const [pid, p] of Object.entries(data.players)) {
          if (pid === socketManager.playerId) continue;
          upsertRemotePlayer(pid, p);
        }
      }),
      socketManager.on("player_hit", (data) => {
        if (data.target_id === socketManager.playerId) {
          applyDamage({ amount: data.result?.killed ? 100 : 24, direction: data.direction ?? "front" });
        }
      }),
      socketManager.on("player_death", (data) => {
        pushKillFeed({
          killer: data.killer_id,
          victim: data.victim_id,
          weapon: data.weapon,
          ts: Date.now()
        });
        if (data.victim_id === socketManager.playerId) {
          setRespawnAt(Date.now() + 5000);
        }
        if (data.killer_team) addTeamScore(data.killer_team, 1);
      }),
      socketManager.on("player_respawn", (data) => {
        if (data.player_id === socketManager.playerId) {
          respawnPlayer(data.position);
        }
      }),
      socketManager.on("objective_cap", (data) => {
        setObjectiveOwner(data.objective_id, data.team, data.result?.progress ?? 1);
      }),
      socketManager.on("chat_message", (msg) => appendChatMessage(msg))
    ];

    return () => {
      unsub.forEach((fn) => fn());
    };
  }, [
    addTeamScore,
    appendChatMessage,
    applyDamage,
    pushKillFeed,
    removeRemotePlayer,
    respawnPlayer,
    setMatchMode,
    setObjectiveOwner,
    setPlayerIdentity,
    setPlayerPose,
    setRespawnAt,
    upsertRemotePlayer
  ]);

  const gl = useMemo(
    () => ({
      antialias: true,
      powerPreference: "high-performance"
    }),
    []
  );

  return (
    <>
      <Canvas shadows camera={{ fov: 80, near: 0.1, far: 500, position: [8, 90, 8] }} gl={gl}>
        <Scene inMatch={inMatch} />
      </Canvas>

      {!inMatch || menuOpen ? (
        <MainMenu
          onStart={({ name, mode, map_name }) => {
            socketManager.joinMatch({ name, mode, map_name });
          }}
        />
      ) : null}

      <HUD />
      <Scoreboard />
      <DeathScreen />
    </>
  );
}