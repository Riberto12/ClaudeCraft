import { useMemo } from "react";
import { useGameStore } from "../store/gameStore";

export function Minimap() {
  const player = useGameStore((s) => s.player);
  const objectives = useGameStore((s) => s.match.objectives);

  const points = useMemo(
    () =>
      objectives.map((o) => ({
        ...o,
        miniX: 65 + (o.x - player.position.x) * 0.18,
        miniY: 65 + (o.z - player.position.z) * 0.18
      })),
    [objectives, player.position.x, player.position.z]
  );

  return (
    <div
      className="panel"
      style={{
        position: "absolute",
        left: 16,
        bottom: 110,
        width: 130,
        height: 130,
        borderRadius: "50%",
        overflow: "hidden"
      }}
    >
      <svg width="130" height="130" viewBox="0 0 130 130">
        <circle cx="65" cy="65" r="64" fill="rgba(10,25,14,0.82)" stroke="rgba(232,245,233,0.35)" />
        <circle cx="65" cy="65" r="3.5" fill="#ffffff" />
        {points.map((p) => (
          <g key={p.id}>
            <circle
              cx={Math.max(8, Math.min(122, p.miniX))}
              cy={Math.max(8, Math.min(122, p.miniY))}
              r="5"
              fill={p.owner === "A" ? "#42A5F5" : p.owner === "B" ? "#EF5350" : "#FFCA28"}
            />
            <text
              x={Math.max(8, Math.min(122, p.miniX)) + 7}
              y={Math.max(8, Math.min(122, p.miniY)) + 4}
              fill="#E8F5E9"
              fontSize="10"
            >
              {p.id}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}