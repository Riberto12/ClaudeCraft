import { useMemo, useState } from "react";
import { useGameStore } from "../store/gameStore";

export function Scoreboard() {
  const [open, setOpen] = useState(false);

  const player = useGameStore((s) => s.player);
  const remotePlayers = useGameStore((s) => s.remotePlayers);
  const match = useGameStore((s) => s.match);

  useMemo(() => {
    const down = (e) => {
      if (e.code === "Tab") {
        e.preventDefault();
        setOpen(true);
      }
    };
    const up = (e) => {
      if (e.code === "Tab") {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  if (!open) return null;

  const all = [
    {
      id: player.id ?? "local",
      name: player.name,
      team: player.team,
      kills: player.kills,
      deaths: player.deaths,
      assists: player.assists
    },
    ...Object.values(remotePlayers).map((p) => ({
      id: p.id,
      name: p.name ?? p.id,
      team: p.team ?? "A",
      kills: p.kills ?? 0,
      deaths: p.deaths ?? 0,
      assists: p.assists ?? 0
    }))
  ];

  const a = all.filter((p) => p.team === "A").sort((x, y) => y.kills - x.kills);
  const b = all.filter((p) => p.team === "B").sort((x, y) => y.kills - x.kills);

  return (
    <div
      className="panel"
      style={{
        position: "absolute",
        top: "14%",
        left: "50%",
        transform: "translateX(-50%)",
        width: "min(860px, 92vw)",
        padding: "16px",
        pointerEvents: "none",
        zIndex: 40
      }}
    >
      <div style={{ marginBottom: 10, fontWeight: 700 }}>
        SCOREBOARD — {match.mode} | A {match.teamAScore} × {match.teamBScore} B
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <TeamTable title="TIME A" color="#42A5F5" rows={a} />
        <TeamTable title="TIME B" color="#EF5350" rows={b} />
      </div>
    </div>
  );
}

function TeamTable({ title, color, rows }) {
  return (
    <div className="panel" style={{ padding: "10px" }}>
      <div style={{ color, marginBottom: 6, fontWeight: 700 }}>{title}</div>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
        <thead>
          <tr>
            <th align="left">PLAYER</th>
            <th align="right">K</th>
            <th align="right">D</th>
            <th align="right">A</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td align="right">{p.kills}</td>
              <td align="right">{p.deaths}</td>
              <td align="right">{p.assists}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}