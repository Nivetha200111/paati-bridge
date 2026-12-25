# Paati Bridge

A voice call between a grandmother who speaks Tamil and a grandchild who speaks English. Each hears the other's real voice first, then what it means.

Paati is also learning. She picks something she just said, practises it in English in private, and then says it to her grandchild herself, with no translator.

Built for the Sarvam Year-End Hackathon 2026, Call Family More track.

## How it works

1. The grandchild starts a call and sends Paati a link. There is no app to install and no login.
2. Each person holds a button and talks. The other phone plays the real voice straight away, then the translation. Whoever is talking is on screen as a character whose mouth moves with the sound.
3. Under her own lines, Paati can tap "இங்கிலீஷ்ல பழகலாம்". She sees the English written in Tamil letters, hears it slowly, and tries it as often as she likes. Each try slides her sunglasses a little further down.
4. She saves the lines she wants. When she is ready, she says one on the call, and her grandchild sees that she said it herself.

Her practice attempts never leave her phone, and nothing scores her pronunciation.

## Sarvam products used

| Step | Product |
| --- | --- |
| Speech to text, Tamil and English | Saaras v4 |
| Translation | Mayura v1 |
| Reading translations and practice lines aloud | Bulbul v4 Flash |
| Writing English in Tamil letters | Transliteration API |

## Setup

You need Python 3.11 or newer and [uv](https://docs.astral.sh/uv/).

```bash
git clone https://github.com/Nivetha200111/paati-bridge
cd paati-bridge
cp .env.example .env
uv run uvicorn app.main:app --port 8000
```

Add your [Sarvam API key](https://indus.sarvam.ai/key-management) to `.env`. Without a key the app runs in a demo mode with canned lines, and says so on screen.

Open http://localhost:8000, start a call, and open Paati's link in a second window.

Phones only allow the microphone over HTTPS, so two real phones need a hosted copy. The `Dockerfile` runs anywhere that supports WebSockets. Run a single instance, because calls are kept in memory.

## Tests

```bash
uv run pytest
```

To check real speech, translation and delay with your own key (this uses a few credits):

```bash
uv run python -m scripts.live_check
```

## Privacy

Recordings go to Sarvam AI for translation. On this server they stay in memory only, and are dropped about six hours after a call goes quiet, or when it restarts. Anyone with a call's link can join it, so share it only with family.

## Status

Working in a browser in demo mode. Still to do: test with a live Sarvam key, measure the real delay, and try it on two phones.
