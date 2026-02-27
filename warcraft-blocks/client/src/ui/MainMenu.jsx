import { useState } from "react";

const MAPS = [
  { key: "MOUNTAIN_WARFARE", label: "MOUNTAIN WARFARE" },
  { key: "DESERT_STORM", label: "DESERT STORM" },
  { key: "JUNGLE_OPS", label: "JUNGLE OPS" }
];

export function MainMenu({ onStart }) {
  const [name, setName] = useState("Operador");
  const [mode, setMode] = useState("TEAM_DEATHMATCH");
  const [mapName, setMapName] = useState("MOUNTAIN_WARFARE");

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 80,
        display: "grid",
        placeItems: "center",
        background: "radial-gradient(circle at 50% 30%, #1B5E20 0%, #0b0f12 65%)"
      }}
    >
      <div className="panel" style={{ width: "min(560px, 92vw)", padding: 20 }}>
        <h1 style={{ marginTop: 0, marginBottom: 6, letterSpacing: 1.2 }}>WARCRAFT BLOCKS</h1>
        <p style={{ marginTop: 0, opacity: 0.85 }}>
          FPS voxel tático — guerra por zonas com destruição de blocos.
        </p>

        <div style={{ display: "grid", gap: 10 }}>
          <label>
            CALLSIGN
            <input
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 18))}
              style={inputStyle}
            />
          </label>

          <label>
            MODO
            <select value={mode} onChange={(e) => setMode(e.target.value)} style={inputStyle}>
              <option value="TEAM_DEATHMATCH">TEAM DEATHMATCH (100 kills)</option>
              <option value="DOMINATION">DOMINATION (A/B/C)</option>
            </select>
          </label>

          <label>
            MAPA
            <select value={mapName} onChange={(e) => setMapName(e.target.value)} style={inputStyle}>
              {MAPS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <button
          onClick={() => onStart({ name: name || "Operador", mode, map_name: mapName })}
          style={{
            marginTop: 14,
            width: "100%",
            border: "none",
            borderRadius: 10,
            padding: "12px 14px",
            fontWeight: 700,
            fontSize: 16,
            cursor: "pointer",
            background: "linear-gradient(90deg, #1B5E20, #FF6F00)",
            color: "#fff"
          }}
        >
          DEPLOY
        </button>
      </div>
    </div>
  );
}

const inputStyle = {
  display: "block",
  width: "100%",
  marginTop: 5,
  padding: "10px 12px",
  borderRadius: 8,
  border: "1px solid rgba(255,255,255,0.25)",
  background: "rgba(0,0,0,0.45)",
  color: "#E8F5E9",
  outline: "none"
};