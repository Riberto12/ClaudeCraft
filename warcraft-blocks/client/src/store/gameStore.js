import { create } from "zustand";

const INITIAL_LOADOUT = {
  activeWeapon: "AK47",
  ammo: {
    AK47: { current: 30, reserve: 90, magSize: 30 },
    M4A1: { current: 30, reserve: 120, magSize: 30 },
    SNIPER: { current: 5, reserve: 20, magSize: 5 },
    RPG: { current: 2, reserve: 4, magSize: 1 },
    PISTOL: { current: 15, reserve: 999, magSize: 15 },
    KNIFE: { current: 1, reserve: 1, magSize: 1 }
  }
};

const makeMatchState = () => ({
  mode: "TEAM_DEATHMATCH",
  teamAScore: 0,
  teamBScore: 0,
  timerSeconds: 900,
  objectives: [
    { id: "A", x: 80, y: 75, z: 128, owner: null, progress: 0 },
    { id: "B", x: 128, y: 75, z: 80, owner: null, progress: 0 },
    { id: "C", x: 176, y: 75, z: 128, owner: null, progress: 0 }
  ]
});

const makePlayerState = () => ({
  id: null,
  name: "Operador",
  team: "A",
  health: 100,
  maxHealth: 100,
  kills: 0,
  deaths: 0,
  assists: 0,
  streak: 0,
  alive: true,
  respawnAt: null,
  position: { x: 8, y: 90, z: 8 },
  rotation: { yaw: 0, pitch: 0 },
  velocity: { x: 0, y: 0, z: 0 },
  isSprinting: false,
  isCrouching: false,
  hitDirection: null,
  hitFlashAt: 0
});

export const useGameStore = create((set, get) => ({
  player: makePlayerState(),
  match: makeMatchState(),
  loadout: INITIAL_LOADOUT,
  killFeed: [],
  chat: [],
  remotePlayers: {},
  worldSeed: 1337,
  currentMap: "MOUNTAIN_WARFARE",
  connected: false,

  setConnected: (connected) => set({ connected }),

  setPlayerIdentity: ({ id, name, team }) =>
    set((state) => ({
      player: { ...state.player, id, name, team }
    })),

  setPlayerPose: (position, rotation, velocity) =>
    set((state) => ({
      player: { ...state.player, position, rotation, velocity }
    })),

  setMovementState: ({ sprint, crouch }) =>
    set((state) => ({
      player: {
        ...state.player,
        isSprinting: sprint ?? state.player.isSprinting,
        isCrouching: crouch ?? state.player.isCrouching
      }
    })),

  setWeapon: (weaponKey) =>
    set((state) => ({
      loadout: {
        ...state.loadout,
        activeWeapon: weaponKey
      }
    })),

  spendAmmo: (weaponKey, amount = 1) =>
    set((state) => {
      const weapon = state.loadout.ammo[weaponKey];
      if (!weapon || weapon.current <= 0) return state;
      return {
        loadout: {
          ...state.loadout,
          ammo: {
            ...state.loadout.ammo,
            [weaponKey]: {
              ...weapon,
              current: Math.max(0, weapon.current - amount)
            }
          }
        }
      };
    }),

  reloadWeapon: (weaponKey) =>
    set((state) => {
      const weapon = state.loadout.ammo[weaponKey];
      if (!weapon) return state;
      const missing = weapon.magSize - weapon.current;
      if (missing <= 0 || weapon.reserve <= 0) return state;
      const moved = Math.min(missing, weapon.reserve);
      return {
        loadout: {
          ...state.loadout,
          ammo: {
            ...state.loadout.ammo,
            [weaponKey]: {
              ...weapon,
              current: weapon.current + moved,
              reserve: weapon.reserve - moved
            }
          }
        }
      };
    }),

  applyDamage: ({ amount, direction }) =>
    set((state) => {
      if (!state.player.alive) return state;
      const nextHealth = Math.max(0, state.player.health - amount);
      const alive = nextHealth > 0;
      return {
        player: {
          ...state.player,
          health: nextHealth,
          alive,
          deaths: alive ? state.player.deaths : state.player.deaths + 1,
          streak: alive ? state.player.streak : 0,
          hitDirection: direction ?? state.player.hitDirection,
          hitFlashAt: Date.now()
        }
      };
    }),

  addKill: () =>
    set((state) => ({
      player: {
        ...state.player,
        kills: state.player.kills + 1,
        streak: state.player.streak + 1
      }
    })),

  respawnPlayer: (position) =>
    set((state) => ({
      player: {
        ...state.player,
        alive: true,
        health: state.player.maxHealth,
        position,
        velocity: { x: 0, y: 0, z: 0 },
        hitDirection: null
      }
    })),

  setRespawnAt: (ts) =>
    set((state) => ({
      player: { ...state.player, respawnAt: ts, alive: false }
    })),

  pushKillFeed: (item) =>
    set((state) => ({
      killFeed: [item, ...state.killFeed].slice(0, 6)
    })),

  setMatchMode: (mode) =>
    set((state) => ({
      match: { ...state.match, mode }
    })),

  setMatchTimer: (timerSeconds) =>
    set((state) => ({
      match: { ...state.match, timerSeconds }
    })),

  addTeamScore: (team, delta = 1) =>
    set((state) => ({
      match: {
        ...state.match,
        teamAScore: team === "A" ? state.match.teamAScore + delta : state.match.teamAScore,
        teamBScore: team === "B" ? state.match.teamBScore + delta : state.match.teamBScore
      }
    })),

  setObjectiveOwner: (objectiveId, owner, progress = 1) =>
    set((state) => ({
      match: {
        ...state.match,
        objectives: state.match.objectives.map((o) =>
          o.id === objectiveId ? { ...o, owner, progress } : o
        )
      }
    })),

  setRemotePlayers: (remotePlayers) => set({ remotePlayers }),

  upsertRemotePlayer: (id, data) =>
    set((state) => ({
      remotePlayers: {
        ...state.remotePlayers,
        [id]: { ...(state.remotePlayers[id] ?? {}), ...data }
      }
    })),

  removeRemotePlayer: (id) =>
    set((state) => {
      const next = { ...state.remotePlayers };
      delete next[id];
      return { remotePlayers: next };
    }),

  appendChatMessage: (msg) =>
    set((state) => ({
      chat: [...state.chat, msg].slice(-50)
    })),

  resetMatch: () =>
    set({
      player: makePlayerState(),
      match: makeMatchState(),
      loadout: INITIAL_LOADOUT,
      killFeed: [],
      remotePlayers: {}
    }),

  getActiveAmmo: () => {
    const state = get();
    const key = state.loadout.activeWeapon;
    return state.loadout.ammo[key];
  }
}));