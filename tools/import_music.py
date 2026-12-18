"""Build the post-city loops from the CC0 downloads listed in sources.json.

Usage: python tools/import_music.py <directory containing the original recordings>
Requires NumPy and imageio-ffmpeg with the rubberband filter.
"""
import json
from pathlib import Path
import re
import subprocess
import sys

from imageio_ffmpeg import get_ffmpeg_exe
import numpy as np


MUSIC = Path(__file__).resolve().parents[1] / 'dist/assets/music'
RATE = 44100
CROSSFADE_BARS = 2


def ffmpeg(*args, pcm=None):
    command = [get_ffmpeg_exe(), '-nostdin', '-hide_banner', '-nostats', *map(str, args)]
    result = subprocess.run(command, input=pcm, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace')[-600:])
    return result.stdout, result.stderr.decode(errors='replace')


def render(source, track):
    bpm = track['bpm']
    frames = round(RATE * 240 * track['bars'] / bpm)
    speed = bpm / track['sourceBpm']
    filters = 'aresample=44100'
    if track['preservePitch']:
        filters += f',rubberband=tempo={speed}:channels=together:transients=crisp'
    else:
        filters += f',asetrate={round(RATE * speed)},aresample={RATE}'

    # Keep two bars before the chosen downbeat for the wrap. Chase! is
    # already a complete loop. Its last sample leads straight into the first.
    start = track['startBar']
    if start:
        seconds = (start - CROSSFADE_BARS) * 240 / track['sourceBpm'] + .025
        seek = ['-ss', seconds]
    else:
        seek = ['-stream_loop', '1']
    raw = ['-ar', RATE, '-ac', 2, '-f', 'f32le']
    data, _ = ffmpeg(*seek, '-i', source / track['original'], '-af', filters, *raw, '-')
    audio = np.frombuffer(data, '<f4').reshape(-1, 2)
    lead = round(RATE * 240 * CROSSFADE_BARS / bpm) if start else 0
    loop = audio[lead:lead + frames].copy()
    if len(loop) != frames:
        raise ValueError(f"Recording too short: {track['original']}")
    if lead:
        mix = .5 - .5 * np.cos(np.pi * np.linspace(0, 1, lead)[:, None])
        loop[-lead:] = loop[-lead:] * (1 - mix) + audio[:lead] * mix

    # Leave space for gunfire and match the perceived level of The Rush.
    _, log = ffmpeg(*raw, '-i', '-', '-af', 'ebur128=peak=true', '-f', 'null', '-', pcm=loop.tobytes())
    volume = float(re.findall(r'I:\s+(-?[0-9.]+) LUFS', log)[-1])
    peak = float(re.findall(r'Peak:\s+(-?[0-9.]+) dBFS', log)[-1])
    loop *= 10 ** (min(-16 - volume, -1.25 - peak) / 20)
    output = MUSIC / track['file']
    ffmpeg('-y', *raw, '-i', '-', '-metadata', 'artist=' + track['author'],
           '-metadata', 'title=' + track['title'], '-metadata', 'album=DeadLane',
           '-metadata', 'comment=CC0 1.0 / adapted game loop',
           '-codec:a', 'libmp3lame', '-b:a', '128k', output, pcm=loop.tobytes())
    print(output.name)


if __name__ == '__main__':
    directory = Path(sys.argv[1])
    for entry in json.loads((MUSIC / 'sources.json').read_text(encoding='utf-8')):
        if entry['file'].startswith('rush-'):
            render(directory, entry)
