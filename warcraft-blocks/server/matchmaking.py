from __future__ import annotations

import itertools
import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional


@dataclass(slots=True)
class PlayerSlot:
    player_id: str
    name: str
    team: str
    room_id: str


@dataclass(slots=True)
class Room:
    room_id: str
    map_name: str
    mode: str
    players: Dict[str, PlayerSlot] = field(default_factory=dict)
    max_players: int = 10
    score_a: int = 0
    score_b: int = 0
    running: bool = False


class Matchmaker:
    def __init__(self) -> None:
        self.rooms: Dict[str, Room] = {}
        self._counter = itertools.count(1)

    def _new_room_id(self) -> str:
        return f"room-{next(self._counter):04d}"

    def _pick_team(self, room: Room) -> str:
        count_a = sum(1 for p in room.players.values() if p.team == "A")
        count_b = sum(1 for p in room.players.values() if p.team == "B")
        return "A" if count_a <= count_b else "B"

    def find_or_create_room(self, preferred_mode: str = "TEAM_DEATHMATCH", preferred_map: Optional[str] = None) -> Room:
        for room in self.rooms.values():
            if room.mode == preferred_mode and len(room.players) < room.max_players:
                return room

        room_id = self._new_room_id()
        room = Room(
            room_id=room_id,
            map_name=preferred_map or random.choice(["MOUNTAIN_WARFARE", "DESERT_STORM", "JUNGLE_OPS"]),
            mode=preferred_mode,
        )
        self.rooms[room_id] = room
        return room

    def join_player(self, player_id: str, name: str, mode: str = "TEAM_DEATHMATCH", map_name: Optional[str] = None) -> PlayerSlot:
        room = self.find_or_create_room(preferred_mode=mode, preferred_map=map_name)
        team = self._pick_team(room)
        slot = PlayerSlot(player_id=player_id, name=name, team=team, room_id=room.room_id)
        room.players[player_id] = slot
        if len(room.players) >= 2:
            room.running = True
        return slot

    def remove_player(self, player_id: str) -> Optional[Room]:
        for room in self.rooms.values():
            if player_id in room.players:
                room.players.pop(player_id, None)
                if len(room.players) == 0:
                    self.rooms.pop(room.room_id, None)
                    return None
                if len(room.players) < 2:
                    room.running = False
                return room
        return None

    def room_of(self, player_id: str) -> Optional[Room]:
        for room in self.rooms.values():
            if player_id in room.players:
                return room
        return None

    def get_roster(self, room_id: str) -> List[dict]:
        room = self.rooms.get(room_id)
        if not room:
            return []
        return [
            {"player_id": p.player_id, "name": p.name, "team": p.team, "room_id": p.room_id}
            for p in room.players.values()
        ]

    def list_rooms(self) -> List[dict]:
        return [
            {
                "room_id": r.room_id,
                "map_name": r.map_name,
                "mode": r.mode,
                "players": len(r.players),
                "max_players": r.max_players,
                "running": r.running,
                "score_a": r.score_a,
                "score_b": r.score_b,
            }
            for r in self.rooms.values()
        ]