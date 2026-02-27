import { useEffect, useState } from "react";
import { useGameStore } from "../store/gameStore";
import { socketManager } from "../network/SocketManager";

export function DeathScreen() {
  const player = useGameStore((s) => s.player);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60);
    return () => clearInterval(id);
  }, []);

  if (player.alive) return null;

  const leftMs = Math.max(0, (player.respawnAt ?? now) - now);
  const left = Math.ceil(leftMs / 1000);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background:
          "radial-gradient(circle, rgba(60,60,60,0.22) 0%, rgba(0,0,0,0.88) 70%)",
        zIndex: 70,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "auto",
        backdropFilter: "grayscale(100%)"
      }}
    >
      <div className="panel" style={{ padding: "24px 28px", textAlign: "center", maxWidth: 420 }}>
        <h2 style={{ marginTop: 0, marginBottom: 8 }}>VOCÊ MORREU</h2>
        <p style={{ marginTop: 0, opacity: 0.85 }}>
          Câmera em slow-motion (0.3x) por 2s aplicada via efeito de pós-processo simplificado.
        </p>
        <div style={{ fontSize: 22, marginBottom: 12 }}>Respawn em: {left}s</div>
        <button
          disabled={left > 0}
          onClick={() => socketManager.sendRespawn()}
          style={{
            background: left > 0 ? "#455A64" : "#1B5E20",
            color: "#fff",
            border: "none",
            borderRadius: 8,
            padding: "10px 14px",
            cursor: left > 0 ? "not-allowed" : "pointer"
          }}
        >
          {left > 0 ? "Aguardando..." : "Respawn agora"}
        </button>
      </div>
    </div>
  );
}