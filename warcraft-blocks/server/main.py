from __future__ import annotations

import asyncio
import json
import time
import uuid
from collections import defaultdict
from typing import Any, Awaitable, Callable, Dict, Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from game_logic import GameLogic
from matchmaking import Matchmaker
from redis_manager import RedisManager
from world_gen import MAPS, generate_chunk_payload

app = FastAPI(title="WARCRAFT BLOCKS Server", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

redis_manager = RedisManager()
matchmaker = Matchmaker()
game_logic = GameLogic()

connections: Dict[str, WebSocket] = {}
player_room: Dict[str, str] = {}
room_members: Dict[str, set[str]] = defaultdict(set)
room_ticks: Dict[str, asyncio.Task] = {}


class JoinPayload(BaseModel):
    name: str = Field(default="Operador")
    mode: str = Field(default="TEAM_DEATHMATCH")
    map_name: Optional[str] = Field(default=None)


@app.on_event("startup")
async def on_startup() -> None:
    await redis_manager.connect()


@app.on_event("shutdown")
async def on_shutdown() -> None:
    for task in room_ticks.values():
        task.cancel()
    await redis_manager.close()


@app.get("/health")
async def health() -> dict:
    return {"ok": True, "redis_connected": redis_manager.connected, "rooms": matchmaker.list_rooms()}


@app.get("/maps")
async def maps() -> dict:
    return {"maps": MAPS}


@app.get("/lobbies")
async def lobbies() -> dict:
    return {"rooms": matchmaker.list_rooms()}


@app.post("/matchmaking/join")
async def join_matchmaking(payload: JoinPayload) -> dict:
    pid = f"http-{uuid.uuid4().hex[:12]}"
    slot = matchmaker.join_player(player_id=pid, name=payload.name, mode=payload.mode, map_name=payload.map_name)
    room = matchmaker.rooms[slot.room_id]
    map_cfg = MAPS[room.map_name]
    spawn = map_cfg["spawn_a"] if slot.team == "A" else map_cfg["spawn_b"]

    objectives = []
    for idx, pos in enumerate(map_cfg.get("objectives", [])):
        objectives.append({"id": chr(65 + idx), "position": {"x": pos[0], "y": pos[1], "z": pos[2]}})

    game_logic.ensure_room(room.room_id, room.mode, room.map_name, objectives=objectives)
    game_logic.join_player(room.room_id, pid, payload.name, slot.team, spawn)

    return {
        "player_id": pid,
        "room_id": room.room_id,
        "team": slot.team,
        "mode": room.mode,
        "map_name": room.map_name,
        "spawn": {"x": spawn[0], "y": spawn[1], "z": spawn[2]},
    }


async def send_safe(ws: WebSocket, data: dict) -> None:
    try:
        await ws.send_json(data)
    except Exception:
        pass


async def broadcast_room(room_id: str, payload: dict, exclude: Optional[str] = None) -> None:
    members = list(room_members.get(room_id, set()))
    for pid in members:
        if exclude and pid == exclude:
            continue
        ws = connections.get(pid)
        if ws:
            await send_safe(ws, payload)


def get_spawn_for_team(map_name: str, team: str) -> tuple[int, int, int]:
    cfg = MAPS.get(map_name, MAPS["MOUNTAIN_WARFARE"])
    return cfg["spawn_a"] if team == "A" else cfg["spawn_b"]


async def ensure_tick(room_id: str) -> None:
    if room_id in room_ticks and not room_ticks[room_id].done():
        return
    room_ticks[room_id] = asyncio.create_task(game_tick(room_id))


async def game_tick(room_id: str) -> None:
    while True:
        room = game_logic.rooms.get(room_id)
        if room is None:
            break

        if room.mode == "DOMINATION":
            dom = game_logic.domination_tick(room_id)
            await broadcast_room(room_id, {"event": "domination_score", "data": dom})

        snapshot = game_logic.snapshot(room_id)
        await redis_manager.set_json(f"room:{room_id}:snapshot", snapshot, ex=15)
        await broadcast_room(room_id, {"event": "game_state", "data": snapshot})
        await asyncio.sleep(0.05)


async def handle_player_join(player_id: str, payload: dict[str, Any]) -> None:
    name = payload.get("name", "Operador")
    mode = payload.get("mode", "TEAM_DEATHMATCH")
    map_name = payload.get("map_name")
    slot = matchmaker.join_player(player_id=player_id, name=name, mode=mode, map_name=map_name)
    room = matchmaker.rooms[slot.room_id]
    map_cfg = MAPS[room.map_name]

    objectives = []
    for idx, pos in enumerate(map_cfg.get("objectives", [])):
        objectives.append({"id": chr(65 + idx), "position": {"x": pos[0], "y": pos[1], "z": pos[2]}})
    game_logic.ensure_room(room.room_id, room.mode, room.map_name, objectives=objectives)

    spawn = get_spawn_for_team(room.map_name, slot.team)
    game_logic.join_player(room.room_id, player_id, name, slot.team, spawn)

    player_room[player_id] = room.room_id
    room_members[room.room_id].add(player_id)

    await ensure_tick(room.room_id)

    ws = connections[player_id]
    await send_safe(
        ws,
        {
            "event": "join_ack",
            "data": {
                "player_id": player_id,
                "room_id": room.room_id,
                "team": slot.team,
                "mode": room.mode,
                "map_name": room.map_name,
                "spawn": {"x": spawn[0], "y": spawn[1], "z": spawn[2]},
                "roster": matchmaker.get_roster(room.room_id),
            },
        },
    )

    await broadcast_room(
        room.room_id,
        {"event": "player_joined", "data": {"player_id": player_id, "name": name, "team": slot.team}},
        exclude=player_id,
    )


async def handle_player_move(player_id: str, payload: dict[str, Any]) -> None:
    room_id = player_room.get(player_id)
    if not room_id:
        return
    game_logic.update_pose(
        room_id=room_id,
        player_id=player_id,
        position=payload.get("position", {}),
        rotation=payload.get("rotation", {}),
        velocity=payload.get("velocity", {}),
    )


async def handle_player_shoot(player_id: str, payload: dict[str, Any]) -> None:
    room_id = player_room.get(player_id)
    if not room_id:
        return
    await broadcast_room(
        room_id,
        {
            "event": "player_shoot",
            "data": {
                "player_id": player_id,
                "weapon": payload.get("weapon", "AK47"),
                "origin": payload.get("origin"),
                "direction": payload.get("direction"),
                "timestamp": time.time(),
            },
        },
        exclude=player_id,
    )


async def handle_player_hit(player_id: str, payload: dict[str, Any]) -> None:
    room_id = player_room.get(player_id)
    if not room_id:
        return
    target_id = payload.get("target_id")
    weapon = payload.get("weapon", "AK47")
    damage = payload.get("damage")

    result = game_logic.apply_hit(room_id, player_id, target_id, weapon, damage)
    if not result.get("ok"):
        return

    await broadcast_room(
        room_id,
        {
            "event": "player_hit",
            "data": {
                "attacker_id": player_id,
                "target_id": target_id,
                "weapon": weapon,
                "result": result,
            },
        },
    )

    if result.get("killed"):
        await handle_player_death(
            player_id,
            {
                "target_id": target_id,
                "weapon": weapon,
                "position": payload.get("position"),
                "streak": result.get("attacker_streak", 0),
            },
        )


async def handle_player_death(player_id: str, payload: dict[str, Any]) -> None:
    room_id = player_room.get(player_id)
    if not room_id:
        return
    await broadcast_room(
        room_id,
        {
            "event": "player_death",
            "data": {
                "killer_id": player_id,
                "victim_id": payload.get("target_id"),
                "weapon": payload.get("weapon", "AK47"),
                "position": payload.get("position"),
                "streak": payload.get("streak", 0),
            },
        },
    )


async def handle_player_respawn(player_id: str, payload: dict[str, Any]) -> None:
    room_id = player_room.get(player_id)
    if not room_id:
        return

    room_state = game_logic.rooms.get(room_id)
    if not room_state:
        return

    player = room_state.players.get(player_id)
    if not player:
        return

    if not game_logic.can_respawn(room_id, player_id):
        return

    spawn = get_spawn_for_team(room_state.map_name, player.team)
    updated = game_logic.respawn(room_id, player_id, spawn)
    if not updated:
        return

    await broadcast_room(
        room_id,
        {
            "event": "player_respawn",
            "data": {
                "player_id": player_id,
                "position": updated.position,
                "health": updated.health,
            },
        },
    )


async def handle_blocks_destroy(player_id: str, payload: dict[str, Any]) -> None:
    room_id = player_room.get(player_id)
    if not room_id:
        return

    destroyed = payload.get("destroyed", [])
    await redis_manager.push_list(f"room:{room_id}:destroyed_blocks", destroyed, max_items=300)
    await broadcast_room(
        room_id,
        {
            "event": "blocks_destroy",
            "data": {"player_id": player_id, "origin": payload.get("origin"), "destroyed": destroyed},
        },
        exclude=player_id,
    )


async def handle_objective_cap(player_id: str, payload: dict[str, Any]) -> None:
    room_id = player_room.get(player_id)
    if not room_id:
        return

    room_state = game_logic.rooms.get(room_id)
    if not room_state:
        return

    player = room_state.players.get(player_id)
    if not player:
        return

    result = game_logic.capture_objective(
        room_id=room_id,
        objective_id=payload.get("objective_id", "A"),
        team=player.team,
        delta=float(payload.get("delta", 0.2)),
    )

    await broadcast_room(
        room_id,
        {
            "event": "objective_cap",
            "data": {
                "player_id": player_id,
                "objective_id": payload.get("objective_id"),
                "team": player.team,
                "result": result,
            },
        },
    )


async def handle_chat(player_id: str, payload: dict[str, Any]) -> None:
    room_id = player_room.get(player_id)
    if not room_id:
        return

    msg = {
        "player_id": player_id,
        "scope": payload.get("scope", "team"),
        "text": payload.get("text", "").strip()[:180],
        "timestamp": time.time(),
    }
    await redis_manager.push_list(f"room:{room_id}:chat", msg, max_items=200)
    await broadcast_room(room_id, {"event": "chat_message", "data": msg})


async def handle_chunk_request(player_id: str, payload: dict[str, Any]) -> None:
    ws = connections.get(player_id)
    room_id = player_room.get(player_id)
    if not ws or not room_id:
        return

    room = game_logic.rooms.get(room_id)
    map_name = room.map_name if room else "MOUNTAIN_WARFARE"
    cx = int(payload.get("chunk_x", 0))
    cz = int(payload.get("chunk_z", 0))
    chunk = generate_chunk_payload(cx, cz, map_name=map_name)
    await send_safe(ws, {"event": "chunk_data", "data": chunk})


EventHandler = Callable[[str, dict[str, Any]], Awaitable[None]]

EVENTS: Dict[str, EventHandler] = {
    "player_join": handle_player_join,
    "player_move": handle_player_move,
    "player_shoot": handle_player_shoot,
    "player_hit": handle_player_hit,
    "player_death": handle_player_death,
    "player_respawn": handle_player_respawn,
    "blocks_destroy": handle_blocks_destroy,
    "objective_cap": handle_objective_cap,
    "chat_message": handle_chat,
    "chunk_request": handle_chunk_request,
}


@app.websocket("/ws")
async def ws_handler(websocket: WebSocket) -> None:
    await websocket.accept()
    player_id = f"ws-{uuid.uuid4().hex[:12]}"
    connections[player_id] = websocket

    await send_safe(websocket, {"event": "welcome", "data": {"player_id": player_id, "events": list(EVENTS.keys())}})

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                continue

            event = msg.get("event")
            payload = msg.get("data", {})
            handler = EVENTS.get(event)
            if handler:
                await handler(player_id, payload)
    except WebSocketDisconnect:
        pass
    finally:
        room_id = player_room.pop(player_id, None)
        connections.pop(player_id, None)

        room = matchmaker.remove_player(player_id)
        if room_id:
            room_members[room_id].discard(player_id)
            game_logic.leave_player(room_id, player_id)
            await broadcast_room(room_id, {"event": "player_left", "data": {"player_id": player_id}})

            if room is None and room_id in room_ticks:
                room_ticks[room_id].cancel()
                room_ticks.pop(room_id, None)