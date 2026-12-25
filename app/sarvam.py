"""The four Sarvam calls this app makes, plus a stand-in for when there is no key."""

import asyncio
import base64
import io
import math
import struct
import wave

import httpx

BASE_URL = "https://api.sarvam.ai"

TAMIL = "ta-IN"
ENGLISH = "en-IN"

# Bulbul v4 Flash voices, chosen by the language being spoken.
VOICES = {TAMIL: "meenakshi_ta_narration", ENGLISH: "shalini_en_companion"}

RETRY_STATUSES = {429, 500, 503}


class SarvamError(Exception):
    """A Sarvam call failed. `stage` says which one, and is safe to show."""

    def __init__(self, stage: str, detail: str):
        super().__init__(f"{stage}: {detail}")
        self.stage = stage


class Sarvam:
    demo = False

    def __init__(self, api_key: str, transport: httpx.AsyncBaseTransport | None = None):
        self._http = httpx.AsyncClient(
            base_url=BASE_URL,
            headers={"api-subscription-key": api_key},
            timeout=httpx.Timeout(15, connect=5),
            transport=transport,
        )

    async def close(self) -> None:
        await self._http.aclose()

    async def _post(self, stage: str, path: str, **kwargs) -> dict:
        """POST with one retry, because a dropped line hurts more than a short wait."""
        problem = ""
        for attempt in range(2):
            if attempt:
                await asyncio.sleep(0.4)
            try:
                response = await self._http.post(path, **kwargs)
            except httpx.HTTPError as error:
                problem = type(error).__name__
                continue
            if response.status_code == 200:
                try:
                    return response.json()
                except ValueError as error:
                    raise SarvamError(stage, "reply was not JSON") from error
            problem = f"HTTP {response.status_code}"
            if response.status_code not in RETRY_STATUSES:
                break
        raise SarvamError(stage, problem)

    async def hear(self, wav: bytes, language: str) -> str:
        body = await self._post(
            "hear",
            "/speech-to-text",
            files={"file": ("turn.wav", wav, "audio/wav")},
            data={"model": "saaras:v4", "mode": "transcribe", "language_code": language},
        )
        return (body.get("transcript") or "").strip()

    async def translate(self, text: str, source: str, target: str) -> str:
        payload = {
            "input": text[:1000],
            "source_language_code": source,
            "target_language_code": target,
            "model": "mayura:v1",
            # Everyday speech without swapping Tamil words for English ones.
            "mode": "classic-colloquial",
        }
        if source == TAMIL:
            payload["speaker_gender"] = "Female"
        body = await self._post("translate", "/translate", json=payload)
        return (body.get("translated_text") or "").strip()

    async def in_tamil_letters(self, english: str) -> str:
        """How an English line sounds, written so a Tamil reader can say it."""
        body = await self._post(
            "tamil letters",
            "/transliterate",
            json={
                "input": english[:1000],
                "source_language_code": ENGLISH,
                "target_language_code": TAMIL,
                "spoken_form": True,
                "spoken_form_numerals_language": "english",
            },
        )
        return (body.get("transliterated_text") or "").strip()

    async def speak(self, text: str, language: str, pace: float = 1.0) -> bytes:
        body = await self._post(
            "speak",
            "/text-to-speech",
            json={
                "text": text[:2500],
                "language_code": language,
                "model": "bulbul:v4-flash",
                "speaker": VOICES[language],
                "pace": pace,
                "output_audio_codec": "mp3",
            },
        )
        try:
            return base64.b64decode(body["audios"][0])
        except (KeyError, IndexError, TypeError, ValueError) as error:
            raise SarvamError("speak", "reply had no audio") from error


class DemoSarvam:
    """Canned lines so the app can be tried without a key. It does not listen."""

    demo = True

    LINES = {
        TAMIL: [
            ("சாப்டியா கண்ணா?", "Did you eat, dear?", "டிட் யூ ஈட், டியர்?"),
            ("எப்ப வீட்டுக்கு வருவ?", "When will you come home?", "வென் வில் யூ கம் ஹோம்?"),
            ("உன்ன நெனச்சுக்கிட்டே இருக்கேன்.", "I keep thinking of you.", "ஐ கீப் திங்கிங் ஆஃப் யூ."),
        ],
        ENGLISH: [
            ("Yes Paati, I ate. Did you?", "சாப்பிட்டேன் பாட்டி. நீங்க சாப்பிட்டீங்களா?", ""),
            ("I will come in January!", "ஜனவரில வர்றேன்!", ""),
        ],
    }

    def __init__(self, delay: float = 0.3):
        self._delay = delay
        self._count = {TAMIL: 0, ENGLISH: 0}

    async def close(self) -> None:
        pass

    async def hear(self, wav: bytes, language: str) -> str:
        await asyncio.sleep(self._delay)
        lines = self.LINES[language]
        line = lines[self._count[language] % len(lines)]
        self._count[language] += 1
        return line[0]

    async def translate(self, text: str, source: str, target: str) -> str:
        await asyncio.sleep(self._delay)
        return next(line[1] for line in self.LINES[source] if line[0] == text)

    async def in_tamil_letters(self, english: str) -> str:
        await asyncio.sleep(self._delay)
        return next(line[2] for line in self.LINES[TAMIL] if line[1] == english)

    async def speak(self, text: str, language: str, pace: float = 1.0) -> bytes:
        await asyncio.sleep(self._delay)
        return chime(523 if language == TAMIL else 659)


def chime(frequency: float, seconds: float = 0.6, rate: int = 16000) -> bytes:
    """A soft tone as WAV, standing in for a spoken line."""
    total = int(seconds * rate)
    samples = (
        int(6000 * math.sin(2 * math.pi * frequency * i / rate) * math.exp(-4 * i / total))
        for i in range(total)
    )
    out = io.BytesIO()
    with wave.open(out, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(b"".join(struct.pack("<h", s) for s in samples))
    return out.getvalue()
