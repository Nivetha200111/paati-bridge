"""A whole call, from one phone to the other."""

import io
import wave

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.sarvam import ENGLISH, TAMIL, DemoSarvam, SarvamError


def recording(seconds=1.0, rate=16000, channels=1):
    out = io.BytesIO()
    with wave.open(out, "wb") as wav:
        wav.setnchannels(channels)
        wav.setsampwidth(2)
        wav.setframerate(rate)
        wav.writeframes(b"\1\0" * int(seconds * rate) * channels)
    return out.getvalue()


class Fake(DemoSarvam):
    def __init__(self):
        super().__init__(delay=0)
        self.calls = []
        self.fail_at = None

    def _note(self, name, *details):
        self.calls.append((name, *details))
        if name == self.fail_at:
            raise SarvamError(name, "broken")

    async def hear(self, wav, language):
        self._note("hear", language)
        return await super().hear(wav, language)

    async def translate(self, text, source, target):
        self._note("translate", source, target)
        return await super().translate(text, source, target)

    async def in_tamil_letters(self, english):
        self._note("letters")
        return await super().in_tamil_letters(english)

    async def speak(self, text, language, pace=1.0):
        self._note("speak", language, pace)
        return await super().speak(text, language, pace)


class Call:
    def __init__(self, client, fake):
        self.client, self.fake = client, fake
        self.code = client.post("/api/rooms").json()["code"]
        self.api = f"/api/rooms/{self.code}"

    def join(self, role):
        return self.client.websocket_connect(f"/ws/{self.code}/{role}")

    def say(self, sender, wav=None, **form):
        return self.client.post(
            f"{self.api}/turns",
            data={"sender": sender, **form},
            files={"audio": ("turn.wav", wav or recording(), "audio/wav")},
        )


def next_of(socket, kind):
    while True:
        message = socket.receive_json()
        if message["type"] == kind:
            return message


@pytest.fixture
def call():
    fake = Fake()
    with TestClient(create_app(fake, daily_turns=3)) as client:
        yield Call(client, fake)


def test_the_real_voice_arrives_before_the_translation(call):
    voice = recording(1.5)
    with call.join("child") as child:
        assert call.say("paati", voice).status_code == 202
        first = next_of(child, "turn")["turn"]
        assert first["translation"] == ""
        assert call.client.get(f"{call.api}/clips/{first['voice']}").content == voice
        done = next_of(child, "translated")
        assert done["turn"]["text"] == "Did you eat, dear?"
        assert call.client.get(f"{call.api}/clips/{done['turn']['translation']}").content[:4] == b"RIFF"
        assert set(done["timing"]) == {"hear_ms", "translate_ms", "speak_ms", "total_ms"}


def test_each_side_is_translated_into_the_others_language(call):
    with call.join("child") as child:
        call.say("child")
        next_of(child, "translated")
    assert call.fake.calls == [("hear", ENGLISH), ("translate", ENGLISH, TAMIL), ("speak", TAMIL, 1.0)]


@pytest.mark.parametrize("stage", ["hear", "translate", "speak"])
def test_a_failed_translation_never_costs_the_voice(call, stage):
    call.fake.fail_at = stage
    with call.join("child") as child:
        call.say("paati")
        voice = next_of(child, "turn")["turn"]["voice"]
        assert next_of(child, "failed")["turn"]["failed"] == stage
        assert call.client.get(f"{call.api}/clips/{voice}").status_code == 200


def test_paati_practises_without_the_grandchild_knowing(call):
    with call.join("child") as child, call.join("paati") as paati:
        call.say("paati")
        turn = next_of(paati, "translated")["turn"]
        next_of(child, "translated")
        ready = call.client.post(f"{call.api}/turns/{turn['id']}/practice").json()
        assert ready["english"] == "Did you eat, dear?"
        assert ready["tamil_letters"] == "டிட் யூ ஈட், டியர்?"
        assert ("speak", ENGLISH, 0.8) in call.fake.calls
        # The next thing the grandchild's phone hears about is the next line, not the practice.
        call.say("child")
        assert child.receive_json()["type"] == "turn"


def test_practice_is_prepared_once(call):
    with call.join("paati") as paati:
        call.say("paati")
        url = f"{call.api}/turns/{next_of(paati, 'translated')['turn']['id']}/practice"
        assert call.client.post(url).json() == call.client.post(url).json()
    assert call.fake.calls.count(("letters",)) == 1


def test_her_own_english_goes_straight_through(call):
    with call.join("child") as child:
        call.say("paati", own_english="Did you eat, dear?")
        assert next_of(child, "turn")["turn"]["own_english"] == "Did you eat, dear?"
    assert call.fake.calls == []


def test_only_paati_can_send_her_own_english(call):
    assert call.say("child", own_english="hello").status_code == 422


def test_only_her_translated_lines_can_be_practised(call):
    with call.join("child") as child:
        call.say("child")
        turn = next_of(child, "translated")["turn"]
    assert call.client.post(f"{call.api}/turns/{turn['id']}/practice").status_code == 404


def test_the_speaker_learns_when_their_voice_started_playing(call):
    with call.join("child") as child, call.join("paati") as paati:
        call.say("child")
        turn = next_of(paati, "turn")["turn"]
        paati.send_json({"type": "playing", "id": turn["id"], "part": "voice"})
        assert next_of(child, "playing") == {"type": "playing", "id": turn["id"], "part": "voice"}


def test_a_phone_that_reconnects_gets_the_conversation_back(call):
    with call.join("paati") as paati:
        call.say("paati")
        next_of(paati, "translated")
    with call.join("paati") as paati:
        [turn] = next_of(paati, "history")["turns"]
        assert turn["text"] == "Did you eat, dear?"


def test_presence_follows_both_phones(call):
    with call.join("child") as child:
        assert next_of(child, "presence")["paati"] is False
        with call.join("paati"):
            assert next_of(child, "presence")["paati"] is True
        assert next_of(child, "presence")["paati"] is False


def test_nonsense_on_the_socket_is_ignored(call):
    with call.join("child") as child:
        next_of(child, "presence")
        child.send_json(["not", "an", "object"])
        child.send_json({"type": "playing", "id": "nope", "part": "voice"})
        call.say("paati")
        assert next_of(child, "turn")


def test_the_daily_limit_stops_translation_but_not_the_voice(call):
    with call.join("child") as child:
        for _ in range(3):
            call.say("paati")
            next_of(child, "translated")
        call.say("paati")
        turn = next_of(child, "turn")["turn"]
        assert turn["failed"] == "daily limit"
        assert turn["voice"]
    assert len([c for c in call.fake.calls if c[0] == "hear"]) == 3


@pytest.mark.parametrize(
    "wav, status",
    [
        (b"not audio at all", 415),
        (recording(rate=44100), 415),
        (recording(channels=2), 415),
        (recording(0.1), 422),
        (recording(29.5), 413),
        (recording(40), 413),
    ],
)
def test_bad_recordings_are_refused(call, wav, status):
    assert call.say("paati", wav).status_code == status
    assert call.fake.calls == []


def test_calls_are_separate(call):
    other = Call(call.client, call.fake)
    with call.join("child") as child:
        call.say("paati")
        voice = next_of(child, "turn")["turn"]["voice"]
    assert call.client.get(f"{other.api}/clips/{voice}").status_code == 404


def test_unknown_calls_are_closed(call):
    assert call.client.post("/api/rooms/nope/turns", data={"sender": "paati"}).status_code in (404, 422)
    with call.client.websocket_connect("/ws/nope/child") as socket:
        assert socket.receive()["code"] == 4404


def test_pages_load(call):
    for path in ("/", f"/call/{call.code}/paati", f"/call/{call.code}/child", "/static/call.js"):
        assert call.client.get(path).status_code == 200
    assert call.client.get(f"/call/{call.code}/stranger").status_code == 422
