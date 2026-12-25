"""Request shapes, checked against docs.sarvam.ai on 25 December 2026."""

import asyncio
import base64
import json

import httpx
import pytest

from app.sarvam import ENGLISH, TAMIL, Sarvam, SarvamError


def run(reply, work):
    """Runs `work(client)` against a fake server and returns (result, requests seen)."""
    seen = []

    def handle(request):
        seen.append(request)
        return reply(len(seen)) if callable(reply) else httpx.Response(200, json=reply)

    async def go():
        client = Sarvam("test-key", httpx.MockTransport(handle))
        try:
            return await work(client)
        finally:
            await client.close()

    return asyncio.run(go()), seen


def test_hear_sends_the_recording_and_language():
    text, [request] = run({"transcript": " சாப்டியா? "}, lambda s: s.hear(b"RIFFdata", TAMIL))
    body = request.content.decode("utf-8", "replace")
    assert text == "சாப்டியா?"
    assert request.url == "https://api.sarvam.ai/speech-to-text"
    assert request.headers["api-subscription-key"] == "test-key"
    for expected in ('name="file"', "RIFFdata", "saaras:v4", "transcribe", "ta-IN"):
        assert expected in body


def test_translate_uses_everyday_speech():
    text, [request] = run(
        {"translated_text": "Did you eat?"}, lambda s: s.translate("சாப்டியா?", TAMIL, ENGLISH)
    )
    assert text == "Did you eat?"
    assert request.url.path == "/translate"
    assert json.loads(request.content) == {
        "input": "சாப்டியா?",
        "source_language_code": "ta-IN",
        "target_language_code": "en-IN",
        "model": "mayura:v1",
        "mode": "classic-colloquial",
        "speaker_gender": "Female",
    }


def test_the_grandchilds_gender_is_not_guessed():
    _, [request] = run({"translated_text": "x"}, lambda s: s.translate("Hi", ENGLISH, TAMIL))
    assert "speaker_gender" not in json.loads(request.content)


def test_english_is_written_in_tamil_letters():
    text, [request] = run(
        {"transliterated_text": "டிட் யூ ஈட்?"}, lambda s: s.in_tamil_letters("Did you eat?")
    )
    sent = json.loads(request.content)
    assert text == "டிட் யூ ஈட்?"
    assert request.url.path == "/transliterate"
    assert (sent["source_language_code"], sent["target_language_code"]) == ("en-IN", "ta-IN")


def test_speak_decodes_audio_and_picks_a_voice_for_the_language():
    audio, [request] = run(
        {"audios": [base64.b64encode(b"sound").decode()]}, lambda s: s.speak("ஹலோ", TAMIL, 0.8)
    )
    sent = json.loads(request.content)
    assert audio == b"sound"
    assert (sent["model"], sent["language_code"], sent["pace"]) == ("bulbul:v4-flash", "ta-IN", 0.8)
    assert "_ta_" in sent["speaker"]


def test_a_busy_reply_is_tried_once_more():
    def reply(count):
        return httpx.Response(503) if count == 1 else httpx.Response(200, json={"transcript": "hi"})

    text, seen = run(reply, lambda s: s.hear(b"x", ENGLISH))
    assert (text, len(seen)) == ("hi", 2)


@pytest.mark.parametrize("status", [400, 402, 403])
def test_errors_that_will_not_fix_themselves_are_not_retried(status):
    seen = []

    def reply(count):
        seen.append(count)
        return httpx.Response(status, json={"error": {"message": "no"}})

    with pytest.raises(SarvamError):
        run(reply, lambda s: s.hear(b"x", ENGLISH))
    assert seen == [1]


def test_missing_audio_is_an_error_not_a_crash():
    with pytest.raises(SarvamError):
        run({"audios": []}, lambda s: s.speak("hi", ENGLISH))
