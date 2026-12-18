# Recorded monster voices

All boss voices in v0.10 are edited library samples, replacing the synthesized v0.9 voices.

- **pauliuw — Monster or beast sounds**, CC0 1.0: https://opengameart.org/content/monster-or-beast-sounds
  - Boss roars 1–8: Beast Growl 2, Beast Growl 4, Beast Growl 3, Beast Growl 1, Demon Growl (second excerpt, from 3.2 s), Demon Growl (first excerpt), Beast Growl 5, Beast Growl.
  - Boss death: Dieing Beast.
- **Ogrebane — Monster Sound Pack, Volume 1**, CC0 1.0: https://opengameart.org/content/monster-sound-pack-volume-1
  - Eight separate short attack vocalizations from Monster-Sounds-Volume-2: Monster-1, Monster-2, Monster-3, monster-14, monster-15, monster-11, Monster-6, monster-16.

License: https://creativecommons.org/publicdomain/zero/1.0/

Edits: silence trimming, a 60 Hz high-pass / 8.5 kHz low-pass, level normalization, short edge fades, mono PCM at 22050 Hz. The original pitch is retained; playback is at 1×. Roars, attacks and death are independent samples. Full per-file provenance is in sources.json.

UI, shot and impact tones remain original procedural game effects.

## Crowd voices (v0.15)

**EmoPreben — Zombie Moans 01**, CC0 1.0: https://opengameart.org/content/zombie-moans-01-by-emopreben

Three original human zombie vocal recordings from zombiemoans_-_wav.zip, tracks 5–7. Edits: silence trimming, mono mixdown, 95 Hz high-pass / 2.6 kHz low-pass, peak normalization, edge fades, PCM16 at 22050 Hz. Original pitch retained. Per-file provenance: crowd-sources.json. Foot shuffles are original generated effects; no television soundtracks or recordings are used.

## Continuous crowd bed (v0.16)

Additional voices: **Darsycho — Zombie moans**, CC0 1.0: https://opengameart.org/content/zombie-moans. Original Ogg file retained. Voiced excerpts from this recording and the three EmoPreben recordings are layered, without changing pitch, into a continuous stereo loop. Independent original-pitch groans and generated foot shuffles add foreground detail.

## Location clearance (v0.55)

The checkpoint effect in `medal.mp3` blends original synthesized impacts, air and resonances with bass drum, mallet and cymbal samples from [VSCO 2 Community Edition](https://versilian-studios.com/vsco-community/) recordings by Versilian Studios, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The instrument filenames, edits, tuning, envelopes and stereo mix are in `tools/medal.py`. To render the effect with NumPy and FFmpeg, run `python tools/medal.py /path/to/VSCO-2-CE` with the [source samples](https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e).
