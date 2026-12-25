"""Paati Bridge: a voice call between two phones and two languages."""

import asyncio
import io
import logging
import os
import time
import wave
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import FastAPI, Form, HTTPException, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from .rooms import ROLES, Practice, Room, Rooms, Turn
from .sarvam import ENGLISH, TAMIL, DemoSarvam, Sarvam, SarvamError

log = logging.getLogger("uvicorn.error")

STATIC = Path(__file__).parent / "static"
SPEAKS = {"paati": TAMIL, "child": ENGLISH}
MAX_SECONDS = 29  # Saaras takes up to 30 seconds per request.
MIN_SECONDS = 0.3
MAX_BYTES = 1_000_000  # 29 seconds of 16 kHz mono is about 930 KB.
PRACTICE_PACE = 0.8

Role = Literal["paati", "child"]


class DailyLimit:
    """Stops a public link from spending every credit."""

    def __init__(self, limit: int):
        self.limit = limit
        self._day = ""
        self._used = 0

    def take(self) -> bool:
        today = time.strftime("%Y-%m-%d")
        if today != self._day:
            self._day, self._used = today, 0
        if self._used >= self.limit:
            return False
        self._used += 1
        return True


def check_wav(audio: bytes) -> None:
    """The browser always sends 16 kHz mono WAV, so anything else is refused."""
    try:
        with wave.open(io.BytesIO(audio)) as wav:
            shape = (wav.getnchannels(), wav.getsampwidth(), wav.getframerate())
            # Count the real audio: the header's own length can lie.
            seconds = len(wav.readframes(wav.getnframes())) / 32000
    except (wave.Error, EOFError) as error:
        raise HTTPException(415, "Send a WAV recording") from error
    if shape != (1, 2, 16000):
        raise HTTPException(415, "Send 16 kHz mono 16-bit WAV")
    if seconds < MIN_SECONDS:
        raise HTTPException(422, "Too short")
    if seconds > MAX_SECONDS:
        raise HTTPException(413, "Too long")


async def translate_turn(sarvam, room: Room, turn: Turn) -> None:
    """Runs after the real voice is already on its way, so failing here never blocks it."""
    source = SPEAKS[turn.sender]
    target = ENGLISH if source == TAMIL else TAMIL
    marks = [time.monotonic()]
    try:
        turn.heard = await sarvam.hear(room.clips[turn.voice].audio, source)
        marks.append(time.monotonic())
        if not turn.heard:
            raise SarvamError("hear", "no words found")
        turn.text = await sarvam.translate(turn.heard, source, target)
        marks.append(time.monotonic())
        if not turn.text:
            raise SarvamError("translate", "empty translation")
        audio = await sarvam.speak(turn.text, target)
        marks.append(time.monotonic())
    except SarvamError as error:
        log.warning("turn %s failed at %s", turn.id, error)
        turn.failed = error.stage
    except Exception:
        log.exception("turn %s failed", turn.id)
        turn.failed = "server"
    if turn.failed:
        await room.send({"type": "failed", "turn": turn.public()})
        return
    turn.translation = room.add_clip(audio, "audio/wav" if sarvam.demo else "audio/mpeg")
    steps = [round((b - a) * 1000) for a, b in zip(marks, marks[1:])]
    timing = dict(zip(("hear_ms", "translate_ms", "speak_ms"), steps))
    timing["total_ms"] = round((marks[-1] - turn.received) * 1000)
    log.info("turn %s %s", turn.id, timing)
    await room.send({"type": "translated", "turn": turn.public(), "timing": timing})


def create_app(sarvam=None, daily_turns: int | None = None) -> FastAPI:
    load_dotenv()
    if sarvam is None:
        key = os.environ.get("SARVAM_API_KEY", "").strip()
        sarvam = Sarvam(key) if key else DemoSarvam()
    limit = DailyLimit(daily_turns or int(os.environ.get("DAILY_TURNS", "400")))
    rooms = Rooms()
    running: set[asyncio.Task] = set()

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if sarvam.demo:
            log.warning("No SARVAM_API_KEY: using canned demo lines, not real speech")

        async def tidy():
            while True:
                await asyncio.sleep(600)
                rooms.drop_old()

        running.add(asyncio.create_task(tidy()))
        yield
        for task in running:
            task.cancel()
        await sarvam.close()

    app = FastAPI(title="Paati Bridge", lifespan=lifespan, docs_url=None, redoc_url=None)

    def find(code: str) -> Room:
        room = rooms.get(code)
        if not room:
            raise HTTPException(404, "This call has ended")
        return room

    @app.get("/")
    def home():
        return FileResponse(STATIC / "index.html")

    @app.get("/call/{code}/{role}")
    def call_page(code: str, role: Role):
        return FileResponse(STATIC / f"{role}.html")

    @app.get("/health")
    def health():
        return {"ok": True, "demo": sarvam.demo}

    @app.post("/api/rooms", status_code=201)
    async def new_room():
        room = rooms.create()
        if not room:
            raise HTTPException(503, "Too many calls right now")
        return {"code": room.code}

    @app.post("/api/rooms/{code}/turns", status_code=202)
    async def new_turn(
        request: Request,
        code: str,
        audio: UploadFile,
        sender: Role = Form(),
        own_english: str = Form("", max_length=300),
    ):
        room = find(code)
        if int(request.headers.get("content-length", 0)) > MAX_BYTES + 10_000:
            raise HTTPException(413, "Too long")
        wav = await audio.read(MAX_BYTES + 1)
        if len(wav) > MAX_BYTES:
            raise HTTPException(413, "Too long")
        check_wav(wav)
        own_english = own_english.strip()
        if own_english and sender != "paati":
            raise HTTPException(422, "Only Paati sends her own English")

        turn = room.add_turn(sender, wav, own_english)
        may_translate = not own_english and limit.take()
        if not own_english and not may_translate:
            turn.failed = "daily limit"
        # The real voice goes first. Nothing below can hold it back.
        await room.send({"type": "turn", "turn": turn.public()})
        if may_translate:

            async def in_order():
                async with room.order:
                    await translate_turn(sarvam, room, turn)

            task = asyncio.create_task(in_order())
            running.add(task)
            task.add_done_callback(running.discard)
        return {"id": turn.id}

    @app.post("/api/rooms/{code}/turns/{turn_id}/practice")
    async def practice(code: str, turn_id: str):
        """One of Paati's own lines, ready for her to learn to say in English."""
        room = find(code)
        turn = room.turns.get(turn_id)
        if not turn or turn.sender != "paati" or not turn.translation:
            raise HTTPException(404, "That line is not ready")
        async with turn.practice_lock:
            if not turn.practice:
                if not limit.take():
                    raise HTTPException(429, "Daily limit reached")
                try:
                    letters, audio = await asyncio.gather(
                        sarvam.in_tamil_letters(turn.text),
                        sarvam.speak(turn.text, ENGLISH, PRACTICE_PACE),
                    )
                except SarvamError as error:
                    log.warning("practice for %s failed at %s", turn.id, error)
                    raise HTTPException(502, "Could not prepare this line") from error
                clip = room.add_clip(audio, "audio/wav" if sarvam.demo else "audio/mpeg")
                turn.practice = Practice(turn.text, letters, clip)
        ready = turn.practice
        return {
            "tamil": turn.heard,
            "english": ready.english,
            "tamil_letters": ready.tamil_letters,
            "clip": ready.clip,
        }

    @app.get("/api/rooms/{code}/clips/{clip_id}")
    def clip(code: str, clip_id: str):
        found = find(code).clips.get(clip_id)
        if not found:
            raise HTTPException(404, "That recording is gone")
        return Response(
            found.audio, media_type=found.media_type, headers={"Cache-Control": "private, max-age=3600"}
        )

    @app.websocket("/ws/{code}/{role}")
    async def live(socket: WebSocket, code: str, role: str):
        await socket.accept()
        room = rooms.get(code)
        if not room or role not in ROLES:
            await socket.close(4404)
            return
        # Join before sending history, so a line spoken right now is not missed.
        room.sockets[role].add(socket)
        turns = [turn.public() for turn in room.turns.values()]
        try:
            await socket.send_json({"type": "history", "demo": sarvam.demo, "turns": turns})
            await room.send_presence()
            while True:
                message = await socket.receive_json()
                if not isinstance(message, dict) or message.get("type") != "playing":
                    continue
                turn = room.turns.get(str(message.get("id")))
                # The listener's phone says it started playing, so the speaker can see the delay.
                if turn and turn.sender != role and message.get("part") in ("voice", "translation"):
                    await room.send(
                        {"type": "playing", "id": turn.id, "part": message["part"]}, to=turn.sender
                    )
        except (WebSocketDisconnect, ValueError, KeyError, RuntimeError):
            pass
        finally:
            room.sockets[role].discard(socket)
            await room.send_presence()

    app.mount("/static", StaticFiles(directory=STATIC), name="static")
    return app


app = create_app()
