from __future__ import annotations

import json
import os
from typing import Any, Dict, Optional

from redis.asyncio import Redis

DEFAULT_REDIS_URL = "redis://localhost:6379/0"


class RedisManager:
    def __init__(self, url: Optional[str] = None) -> None:
        self.url = url or os.getenv("REDIS_URL", DEFAULT_REDIS_URL)
        self.client: Optional[Redis] = None
        self._memory_store: Dict[str, str] = {}
        self._connected = False

    async def connect(self) -> None:
        try:
            self.client = Redis.from_url(self.url, decode_responses=True)
            await self.client.ping()
            self._connected = True
        except Exception:
            self.client = None
            self._connected = False

    async def close(self) -> None:
        if self.client:
            await self.client.close()

    @property
    def connected(self) -> bool:
        return self._connected and self.client is not None

    async def set_json(self, key: str, value: Any, ex: Optional[int] = None) -> None:
        raw = json.dumps(value)
        if self.connected:
            await self.client.set(key, raw, ex=ex)
        else:
            self._memory_store[key] = raw

    async def get_json(self, key: str, default: Any = None) -> Any:
        if self.connected:
            raw = await self.client.get(key)
        else:
            raw = self._memory_store.get(key)
        if raw is None:
            return default
        try:
            return json.loads(raw)
        except Exception:
            return default

    async def delete(self, key: str) -> None:
        if self.connected:
            await self.client.delete(key)
        else:
            self._memory_store.pop(key, None)

    async def push_list(self, key: str, value: Any, max_items: int = 100) -> None:
        payload = json.dumps(value)
        if self.connected:
            await self.client.lpush(key, payload)
            await self.client.ltrim(key, 0, max_items - 1)
        else:
            arr = self._memory_store.get(key)
            parsed = json.loads(arr) if arr else []
            parsed.insert(0, value)
            parsed = parsed[:max_items]
            self._memory_store[key] = json.dumps(parsed)

    async def get_list(self, key: str, limit: int = 50) -> list[Any]:
        if self.connected:
            items = await self.client.lrange(key, 0, limit - 1)
            out = []
            for item in items:
                try:
                    out.append(json.loads(item))
                except Exception:
                    continue
            return out
        arr = self._memory_store.get(key)
        if not arr:
            return []
        parsed = json.loads(arr)
        return parsed[:limit]