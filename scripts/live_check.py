"""Runs real lines through Sarvam and times each step. Uses a few credits.

    uv run python -m scripts.live_check

Sarvam speaks each line first, so this checks the words, the translation and the delay.
It cannot show how well a real voice on a real phone is heard.
"""

import asyncio
import base64
import os
import statistics
import sys
import time
from pathlib import Path

from dotenv import load_dotenv

from app.main import PRACTICE_PACE, check_wav
from app.sarvam import ENGLISH, TAMIL, VOICES, Sarvam, SarvamError

OUT = Path("recordings")
LINES = [
    (TAMIL, "சாப்டியா கண்ணா?"),
    (TAMIL, "எப்ப வீட்டுக்கு வருவ?"),
    (TAMIL, "உடம்ப பாத்துக்கோ, நேரத்துக்கு தூங்கு."),
    (TAMIL, "நேத்து கோவிலுக்கு போயிட்டு வந்தேன், ஒரே கூட்டம்."),
    (ENGLISH, "Did you take your medicine, Paati?"),
    (ENGLISH, "I got the job! I start on Monday."),
    (ENGLISH, "I miss your cooking so much."),
    (ENGLISH, "How is your knee? Are you still going for walks?"),
]


async def record(sarvam: Sarvam, text: str, language: str) -> bytes:
    """A line as a phone would send it: 16 kHz mono WAV."""
    body = await sarvam._post(
        "test voice",
        "/text-to-speech",
        json={
            "text": text,
            "language_code": language,
            "model": "bulbul:v4-flash",
            "speaker": VOICES[language],
            "speech_sample_rate": 16000,
            "output_audio_codec": "wav",
        },
    )
    wav = base64.b64decode(body["audios"][0])
    check_wav(wav)
    return wav


async def main(sarvam: Sarvam) -> int:
    OUT.mkdir(exist_ok=True)
    totals, failed = [], 0
    for number, (source, line) in enumerate(LINES, 1):
        target = ENGLISH if source == TAMIL else TAMIL
        print(f"\n{number}. {line}")
        try:
            wav = await record(sarvam, line, source)
            marks = [time.monotonic()]
            heard = await sarvam.hear(wav, source)
            marks.append(time.monotonic())
            text = await sarvam.translate(heard, source, target)
            marks.append(time.monotonic())
            audio = await sarvam.speak(text, target)
            marks.append(time.monotonic())
            print(f"   heard:      {heard}\n   translated: {text}")
            if source == TAMIL:
                letters, slow = await asyncio.gather(
                    sarvam.in_tamil_letters(text), sarvam.speak(text, ENGLISH, PRACTICE_PACE)
                )
                print(f"   practice:   {letters}")
                (OUT / f"{number}-practice.mp3").write_bytes(slow)
        except SarvamError as error:
            failed += 1
            print(f"   FAILED at {error}")
            if "HTTP 402" in str(error) or "HTTP 403" in str(error):
                print("\nSarvam refused the key or it has no credits left, so stopping here.")
                return 1
            continue
        (OUT / f"{number}-translated.mp3").write_bytes(audio)
        hear, translate, speak = (b - a for a, b in zip(marks, marks[1:]))
        totals.append(marks[-1] - marks[0])
        print(f"   delay:      {totals[-1]:.2f}s (hear {hear:.2f}, translate {translate:.2f}, speak {speak:.2f})")

    if totals:
        print(f"\nTypical delay {statistics.median(totals):.2f}s, worst {max(totals):.2f}s, {len(totals)} lines.")
        print(f"Listen to the results in {OUT}/")
    print(f"{failed} failed." if failed else "Nothing failed.")
    return 1 if failed else 0


async def run() -> int:
    load_dotenv()
    key = os.environ.get("SARVAM_API_KEY", "").strip()
    if not key:
        print("Add SARVAM_API_KEY to .env first.")
        return 2
    sarvam = Sarvam(key)
    try:
        return await main(sarvam)
    finally:
        await sarvam.close()


if __name__ == "__main__":
    sys.exit(asyncio.run(run()))
