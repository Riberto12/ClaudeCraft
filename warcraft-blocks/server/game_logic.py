from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Dict, Optional

RESPAWN_SECONDS = 5


WEAPON_DAMAGE = {
    "AK47": 34,
    "M4A1": 24,
    "SNIPER": 120,
    "RPG": 150,
    "PISTOL": 18,
    "KNIFE": 100,
    "GRENADE": 95,
}


@dataclass
class PlayerState:
    player_id: str
    name: str
    team: str
    health: int = 100
    alive: bool = True
    kills: int = 0
    deaths: int = 0
    assists: int = 0
    streak: int = 0
    position: dict = field(default_factory=lambda: {"x": 0.0, "y": 80.0, "z": 0.0})
    rotation: dict = field(default_factory=lambda: {"yaw": 0.0, "pitch": 0.0})
    velocity: dict = field(default_factory=lambda: {"x": 0.0, "y": 0.0, "z": 0.0})
    respawn_at: Optional[float] = None


@dataclass
class ObjectiveState:
    objective_id: str
    position: dict
    owner: Optional[str] = None
    progress: float = 0.0
    captor_team: Optional[str] = None


@dataclass
class RoomState:
    room_id: str
    mode: str
    map_name: str
    players: Dict[str, PlayerState] = field(default_factory=dict)
    score_a: int = 0
    score_b: int = 0
    started_at: float = field(default_factory=time.time)
    ends_at: float = field(default_factory=lambda: time.time() + 15 * 60)
    objectives: Dict[str, ObjectiveState] = field(default_factory=dict)


class GameLogic:
    def __init__(self) -> None:
        self.rooms: Dict[str, RoomState] = {}

    def ensure_room(self, room_id: str, mode: str, map_name: str, objectives: Optional[list[dict]] = None) -> RoomState:
        room = self.rooms.get(room_id)
        if room:
            return room
        room = RoomState(room_id=room_id, mode=mode, map_name=map_name)
        if objectives:
            for o in objectives:
                room.objectives[o["id"]] = ObjectiveState(objective_id=o["id"], position=o["position"])
        self.rooms[room_id] = room
        return room

    def join_player(self, room_id: str, player_id: str, name: str, team: str, spawn: tuple[int, int, int]) -> PlayerState:
        room = self.rooms[room_id]
        state = PlayerState(
            player_id=player_id,
            name=name,
            team=team,
            position={"x": float(spawn[0]), "y": float(spawn[1]), "z": float(spawn[2])},
        )
        room.players[player_id] = state
        return state

    def leave_player(self, room_id: str, player_id: str) -> None:
        room = self.rooms.get(room_id)
        if not room:
            return
        room.players.pop(player_id, None)
        if len(room.players) == 0:
            self.rooms.pop(room_id, None)

    def update_pose(self, room_id: str, player_id: str, position: dict, rotation: dict, velocity: dict) -> None:
        player = self.rooms[room_id].players.get(player_id)
        if not player or not player.alive:
            return
        player.position = position
        player.rotation = rotation
        player.velocity = velocity

    def apply_hit(self, room_id: str, attacker_id: str, target_id: str, weapon: str, raw_damage: Optional[int] = None) -> dict:
        room = self.rooms[room_id]
        attacker = room.players.get(attacker_id)
        target = room.players.get(target_id)

        if not attacker or not target or not attacker.alive or not target.alive:
            return {"ok": False, "reason": "invalid_player_state"}

        if attacker.team == target.team:
            return {"ok": False, "reason": "friendly_fire_disabled"}

        damage = int(raw_damage if raw_damage is not None else WEAPON_DAMAGE.get(weapon, 20))
        target.health = max(0, target.health - damage)

        if target.health > 0:
            return {"ok": True, "killed": False, "target_health": target.health}

        target.alive = False
        target.deaths += 1
        target.streak = 0
        target.respawn_at = time.time() + RESPAWN_SECONDS

        attacker.kills += 1
        attacker.streak += 1

        if attacker.team == "A":
            room.score_a += 1
        else:
            room.score_b += 1

        return {
            "ok": True,
            "killed": True,
            "target_health": 0,
            "respawn_at": target.respawn_at,
            "room_score": {"A": room.score_a, "B": room.score_b},
            "attacker_streak": attacker.streak,
        }

    def can_respawn(self, room_id: str, player_id: str) -> bool:
        player = self.rooms[room_id].players.get(player_id)
        if not player or player.alive:
            return False
        if player.respawn_at is None:
            return True
        return time.time() >= player.respawn_at

    def respawn(self, room_id: str, player_id: str, spawn: tuple[int, int, int]) -> Optional[PlayerState]:
        player = self.rooms[room_id].players.get(player_id)
        if not player:
            return None
        if not self.can_respawn(room_id, player_id):
            return None
        player.alive = True
        player.health = 100
        player.respawn_at = None
        player.position = {"x": float(spawn[0]), "y": float(spawn[1]), "z": float(spawn[2])}
        player.velocity = {"x": 0.0, "y": 0.0, "z": 0.0}
        return player

    def capture_objective(self, room_id: str, objective_id: str, team: str, delta: float) -> dict:
        room = self.rooms[room_id]
        objective = room.objectives.get(objective_id)
        if not objective:
            return {"ok": False, "reason": "objective_not_found"}

        if objective.owner == team:
            objective.progress = 1.0
            objective.captor_team = team
            return {"ok": True, "owner": objective.owner, "progress": objective.progress}

        if objective.captor_team not in (None, team):
            objective.progress = max(0.0, objective.progress - delta)
            if objective.progress <= 0:
                objective.captor_team = team
            return {"ok": True, "owner": objective.owner, "progress": objective.progress}

        objective.captor_team = team
        objective.progress = min(1.0, objective.progress + delta)
        if objective.progress >= 1.0:
            objective.owner = team
            objective.captor_team = team

        return {"ok": True, "owner": objective.owner, "progress": objective.progress}

    def domination_tick(self, room_id: str) -> dict:
        room = self.rooms[room_id]
        a_owned = sum(1 for o in room.objectives.values() if o.owner == "A")
        b_owned = sum(1 for o in room.objectives.values() if o.owner == "B")
        if a_owned > b_owned:
            room.score_a += 1
        elif b_owned > a_owned:
            room.score_b += 1
        return {"A": room.score_a, "B": room.score_b, "owned_a": a_owned, "owned_b": b_owned}

    def snapshot(self, room_id: str) -> dict:
        room = self.rooms[room_id]
        return {
            "room_id": room.room_id,
            "mode": room.mode,
            "map_name": room.map_name,
            "score": {"A": room.score_a, "B": room.score_b},
            "ends_at": room.ends_at,
            "players": {
                pid: {
                    "id": p.player_id,
                    "name": p.name,
                    "team": p.team,
                    "health": p.health,
                    "alive": p.alive,
                    "kills": p.kills,
                    "deaths": p.deaths,
                    "assists": p.assists,
                    "streak": p.streak,
                    "position": p.position,
                    "rotation": p.rotation,
                    "velocity": p.velocity,
                    "respawn_at": p.respawn_at,
                }
                for pid, p in room.players.items()
            },
            "objectives": {
                oid: {
                    "id": o.objective_id,
                    "owner": o.owner,
                    "progress": o.progress,
                    "captor_team": o.captor_team,
                    "position": o.position,
                }
                for oid, o in room.objectives.items()
            },
        }