"""Calls in progress. Everything lives in memory and is dropped after a few hours."""

import asyncio
import secrets
import time
from dataclasses import dataclass, field

from fastapi import WebSocket

ROLES = ("paati", "child")
ROOM_SECONDS = 6 * 60 * 60
MAX_ROOMS = 50  # With TURNS_KEPT, keeps the worst case near 1 GB of audio.
TURNS_KEPT = 20


@dataclass
class Clip:
    audio: bytes
    media_type: str


@dataclass
class Practice:
    english: str
    tamil_letters: str
    clip: str


@dataclass
class Turn:
    id: str
    sender: str
    voice: str
    received: float
    spoken_at: float = field(default_factory=time.time)
    # Paati saying a line in English herself. Never translated.
    own_english: str = ""
    heard: str = ""
    text: str = ""
    translation: str = ""
    failed: str = ""
    practice: Practice | None = None
    practice_lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    def public(self) -> dict:
        return {
            "id": self.id,
            "sender": self.sender,
            "spoken_at": round(self.spoken_at * 1000),
            "voice": self.voice,
            "own_english": self.own_english,
            "heard": self.heard,
            "text": self.text,
            "translation": self.translation,
            "failed": self.failed,
        }


class Room:
    def __init__(self, code: str):
        self.code = code
        self.touched = time.monotonic()
        self.turns: dict[str, Turn] = {}
        self.clips: dict[str, Clip] = {}
        self.sockets: dict[str, set[WebSocket]] = {role: set() for role in ROLES}
        # Translations finish in the order the turns were spoken.
        self.order = asyncio.Lock()

    def add_clip(self, audio: bytes, media_type: str) -> str:
        clip_id = secrets.token_urlsafe(9)
        self.clips[clip_id] = Clip(audio, media_type)
        return clip_id

    def add_turn(self, sender: str, wav: bytes, own_english: str) -> Turn:
        turn = Turn(
            id=secrets.token_urlsafe(6),
            sender=sender,
            voice=self.add_clip(wav, "audio/wav"),
            received=time.monotonic(),
            own_english=own_english,
        )
        self.turns[turn.id] = turn
        while len(self.turns) > TURNS_KEPT:
            old = self.turns.pop(next(iter(self.turns)))
            clips = [old.voice, old.translation, old.practice.clip if old.practice else ""]
            for clip_id in clips:
                self.clips.pop(clip_id, None)
        return turn

    async def send(self, message: dict, to: str | None = None) -> None:
        for role in [to] if to else ROLES:
            for socket in list(self.sockets[role]):
                try:
                    await socket.send_json(message)
                except Exception:  # The phone went away. Its own handler cleans up too.
                    self.sockets[role].discard(socket)

    async def send_presence(self) -> None:
        await self.send({"type": "presence", **{r: bool(self.sockets[r]) for r in ROLES}})


class Rooms:
    def __init__(self):
        self._rooms: dict[str, Room] = {}

    def create(self) -> Room | None:
        self.drop_old()
        if len(self._rooms) >= MAX_ROOMS:
            return None
        room = Room(secrets.token_urlsafe(8))
        self._rooms[room.code] = room
        return room

    def get(self, code: str) -> Room | None:
        self.drop_old()
        room = self._rooms.get(code)
        if room:
            room.touched = time.monotonic()
        return room

    def drop_old(self) -> None:
        cutoff = time.monotonic() - ROOM_SECONDS
        for code, room in list(self._rooms.items()):
            if room.touched < cutoff and not any(room.sockets.values()):
                del self._rooms[code]
