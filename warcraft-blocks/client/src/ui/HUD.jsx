import { useEffect, useMemo, useState } from "react";
import { useGameStore } from "../store/gameStore";
import { Minimap } from "./Minimap";

function formatTimer(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(s / 60)
    .toString()
    .padStart(2, "0");
  const ss = (s % 60).toString().padStart(2, "0");
  return `${mm}:${ss}`;
}

function streakLabel(streak) {
  if (streak >= 8) return "WAR MACHINE";
  if (streak >= 5) return "MEGA KILL";
  if (streak === 4) return "QUADRA KILL";
  if (streak === 3) return "TRIPLE KILL";
  if (streak === 2) return "DOUBLE KILL";
  return null;
}

export function HUD() {
  const player = useGameStore((s) => s.player);
  const match = useGameStore((s) => s.match);
  const loadout = useGameStore((s) => s.loadout);
  const killFeed = useGameStore((s) => s.killFeed);

  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);

  const ammo = loadout.ammo[loadout.activeWeapon];
  const spreadPx = useMemo(() => {
    const speed = Math.hypot(player.velocity.x, player.velocity.z);
    return Math.min(22, 6 + speed * 1.8 + (player.isSprinting ? 6 : 0));
  }, [player.isSprinting, player.velocity.x, player.velocity.z]);

  const showDamageFlash = now - player.hitFlashAt < 170;
  const streak = streakLabel(player.streak);

  return (
    <div className="hud-layer">
      <div
        className="crosshair"
        style={{
          width: `${spreadPx}px`,
          height: `${spreadPx}px`
        }}
      />

      <div className="match-bar panel">
        <span>TIME A: {match.teamAScore}</span>
        <span>×</span>
        <span>TIME B: {match.teamBScore}</span>
        <span>|</span>
        <span>{formatTimer(match.timerSeconds)}</span>
        <span>|</span>
        <span>{match.mode}</span>
      </div>

      <div className="kill-feed">
        {killFeed.map((k, idx) => (
          <div key={`${k.ts}-${idx}`} className="kill-item panel">
            {k.killer} eliminou {k.victim} [{k.weapon}]
          </div>
        ))}
      </div>

      <div className="hp-panel panel">
        <div>HP: {player.health}</div>
        <div className="hp-bar-wrap">
          <div className="hp-bar" style={{ width: `${(player.health / player.maxHealth) * 100}%` }} />
        </div>
      </div>

      <div className="ammo-panel panel">
        {loadout.activeWeapon} — {ammo?.current ?? 0} / {ammo?.reserve ?? 0}
      </div>

      <Minimap />

      {player.hitDirection ? (
        <div
          className="panel"
          style={{
            position: "absolute",
            top: "52%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            padding: "6px 10px",
            color: "#ff5252"
          }}
        >
          DANO: {player.hitDirection}
        </div>
      ) : null}

      {streak ? (
        <div
          className="panel"
          style={{
            position: "absolute",
            top: "72px",
            left: "50%",
            transform: "translateX(-50%)",
            padding: "8px 14px",
            color: "#FFD600",
            fontWeight: 700
          }}
        >
          {streak}
        </div>
      ) : null}

      {showDamageFlash ? <div className="damage-flash" /> : null}
    </div>
  );
}