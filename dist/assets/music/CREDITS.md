# DeadLane soundtrack

- The menu uses [Technovillain](https://opengameart.org/content/technovillain-0) by Joth under CC0 1.0, with its original MP3 and ID3 metadata.
- The default city track is the original [The Rush](https://opengameart.org/content/the-rush) by tebruno99, CC0 1.0. The unmodified recording runs at 110 BPM. Each of the next four locations uses one CC0 1.0 recording, crossfaded over two bars.
- In the selectable Original score, all five regions share a new arrangement of [The Rush](https://opengameart.org/content/the-rush) by tebruno99, also CC0 1.0. The rhythm track combines parts of that recording with drums, pads and bowed parts created for DeadLane.

Afterglow, Sunstrike, White Current, Green Pulse and Hollow Crown are instrumental layers written for this game. Each follows the same 48 bars in A minor at 110 BPM. They are synthesized offline using [score.py](../../../tools/score.py) and [remix.py](../../../tools/remix.py). [sources.json](sources.json) lists the credits for each file.

## Default score after the city

| Region | Source | Artist | Original file |
| --- | --- | --- | --- |
| desert | [A Flawless Getaway](https://opengameart.org/content/a-flawless-getaway) | vitalezzz | `a_flawless_getaway_loop.mp3` |
| snow | [Singularity (Action)](https://opengameart.org/content/singularity-0) | vitalezzz | `singularity_action_0.mp3` |
| jungle | [Chase!](https://opengameart.org/content/chase) | Wolfgang_ | `Chase.ogg` |
| forest | [Neural Malfunction](https://opengameart.org/content/neural-malfunction) | vitalezzz | `neural_malfunction_0.mp3` |

The 48-bar game loops run at 110 BPM. The build adjusts tempo and loudness offline, then encodes stereo MP3s at 128 kbps. Only the current track is fetched until a region change. To rebuild, save the four downloads under the file names above and run `python tools/import_music.py path/to/downloads` with NumPy and imageio-ffmpeg including the rubberband filter. The previous generator `tools/road_music.py` now writes separate legacy files.

## Dusk

The alternative score is original music for DeadLane. Run `python tools/dusk.py` from the repository root with the same dependencies to rebuild its backing track and all five parts. It uses no source recordings. The script reuses the synthesizers and encoder, and leaves the original score and menu files untouched.

The city plays Last Signal, the desert Buried Sun, the snow pass Black Ice, the jungle Undertow and the dark forest Fallen Chapel. All six Dusk files use the same timing as the original score so switching soundtracks can preserve the playhead.

## Rebuilding the original music

Use Python with NumPy, SciPy and imageio-ffmpeg. Keep the **original** MP3 of The Rush outside the output directory. You can extract the exact source from the game repository before the arrangement was added. From the repository root run

```sh
python -c "from pathlib import Path; import subprocess; Path('tmp').mkdir(exist_ok=True); Path('tmp/The Rush.mp3').write_bytes(subprocess.check_output(['git', 'show', 'bfc2dfa:dist/assets/music/the-rush.mp3']))"
python tools/remix.py "tmp/The Rush.mp3"
```

The renderer checks the source SHA-256 before building the backing track and the five layers. The menu track is unchanged. For music previews use the location buttons in `/__qa/atmosphere.html`. The game loads the selected MP3s on demand, then crossfades instrumental layers over two bars without restarting the rhythm.
