# Audio credits and licences

No paid or HeyGen audio is used. The HeyGen music catalog was not used: it needs the separate `heygen` CLI, and its licence terms are not CC0 or the Pixabay licence that this project allows.

## Music beds (CC0 1.0, found through Openverse, hosted on Freesound)

Each bed is the Freesound preview MP3, trimmed, looped where noted, filtered and normalised with ffmpeg (commands below), from the downloaded previews (`captures/audio-cand/`, not kept in git). CC0 needs no attribution; it is given here for transparency.

| File | Source track | Author | Licence | Source page | Processing |
| --- | --- | --- | --- | --- | --- |
| `music/a-drilled-bed.mp3` | "2 Chord Pulse Loop 95BPM.wav" (94.8 bpm, 10.1 s loop) | BaDoink | CC0 1.0 | https://freesound.org/people/BaDoink/sounds/540703 | looped x3, high-pass 55 Hz, low shelf -4 dB at 140 Hz, +4 dB at 1.8 kHz, 28 s, fade out 1.6 s, -16 LUFS, -1.5 dBTP |
| `music/b-monday-bed.mp3` | "Melody loop 110 bpm" (110 bpm, 87.9 s) | DaveJf | CC0 1.0 | https://freesound.org/people/DaveJf/sounds/615592 | from 8.75 s (a bar line), 29 s, high-pass 50 Hz, low shelf -3 dB, fade in 0.4 s / out 1.6 s, -16 LUFS, -1.5 dBTP |
| `music/c-twelve-bed.mp3` | "deep house loop 120.aif" (120 bpm, 16 s loop) | LogicMoon | CC0 1.0 | https://freesound.org/people/LogicMoon/sounds/175829 | looped, 36 s from the first downbeat, fade out 1.6 s, -16 LUFS, -1.5 dBTP |

## Sound effects

| File | Source | Licence |
| --- | --- | --- |
| `sfx/click.mp3`, `sfx/key-press.mp3`, `sfx/pop.mp3`, `sfx/riser.mp3`, `sfx/impact-bass-1.mp3`, `sfx/whoosh-short.mp3`, `sfx/typing.mp3` | Bundled with the `/media-use` skill (`media-use/audio/assets/sfx/`), sourced from Pixabay | Pixabay Content License (https://pixabay.com/service/license-summary/): commercial use, modification and redistribution in videos, no attribution required |
| `sfx/stamp-thump.mp3` | "Thump.mp3" by mpuffenbarger, via Openverse (`media-use resolve --type sfx`) | CC0 1.0, https://freesound.org/people/mpuffenbarger/sounds/683031 |
| `sfx/button-click.mp3` | "button click" by rydra_wong, via Openverse (`media-use resolve --type sfx`) | CC0 1.0, https://freesound.org/people/rydra_wong/sounds/622060 |


One effect the search returned was rejected: "Clock Mechanism Ticking" by qubodup is CC BY 3.0, outside the CC0 / Pixabay rule.

## ffmpeg commands used for the beds

```sh
# A: 02.mp3 = "2 Chord Pulse Loop 95BPM"
ffmpeg -stream_loop 2 -i 02.mp3 -af "highpass=f=55,lowshelf=g=-4:f=140,equalizer=f=1800:t=q:w=1:g=4,atrim=0.035:28.035,asetpts=PTS-STARTPTS,afade=t=in:d=0.12,afade=t=out:st=26.4:d=1.6,loudnorm=I=-16:TP=-1.5:LRA=11" -ar 44100 -b:a 128k a-drilled-bed.mp3
# B: 05.mp3 = "Melody loop 110 bpm"
ffmpeg -ss 8.75 -t 29 -i 05.mp3 -af "highpass=f=50,lowshelf=g=-3:f=140,afade=t=in:d=0.4,afade=t=out:st=27.4:d=1.6,loudnorm=I=-16:TP=-1.5:LRA=11" -ar 44100 -b:a 128k b-monday-bed.mp3
# C: 08.mp3 = "deep house loop 120"
ffmpeg -stream_loop 2 -i 08.mp3 -af "atrim=0.005:36.005,asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st=34.4:d=1.6,loudnorm=I=-16:TP=-1.5:LRA=11" -ar 44100 -b:a 128k c-twelve-bed.mp3
```
