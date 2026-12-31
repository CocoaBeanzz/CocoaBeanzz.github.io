---
math: true
title: "SNURRR: Extracting Textures with Random-Phase FFTs"
date: 2026-04-02
updated: 2026-12-29
tags: [Audio Programming, DSP, Tech, C++, Tech Overview]
project: "SNURRR"
description: "How SNURRR's spectral processor turns a slice of audio into a seamless texture with a single FFT."
seo_title: "Random-Phase FFT Textures: Turn Any Sound into a Loop"
seo_description: "How to turn a slice of audio into a seamless texture with one FFT: keep the magnitude spectrum, randomize the phases, invert. With audio examples."
image: /docs/assets/images/projects/SNURRR/posts/smurrr/smurrr-page.png
also_in: [tools]
---

## Overview
SMURRR is the spectral processor at the core of [SNURRR](/dev/projects/2611-snurrr). The idea was originally drafted as a sampler algorithm in my experimental resampler [TOI](/dev/projects/2504-toi). It takes a slice of audio and generates a texture with the same magnitude spectrum, but none of the original timing. The samplers can then play this texture as a loop or resynthesize it with sine partials.

The signal path is:

`Slice → Zero Padding → FFT → Random Phases → Inverse FFT → Loop`

![The SMURRR page](/docs/assets/images/projects/SNURRR/posts/smurrr/smurrr-page.png "The source slice at the top and the resulting texture at the bottom.")

## Magnitude and Phase
A Fourier Transform over the entire slice describes it as a sum of sines that each run for the full length of the slice. Since none of these sines start or stop, the transient of a snare only exists because their phases align at one point in time and cancel out everywhere else.

SMURRR replaces every phase with a random value between $$-\pi$$ and $$\pi$$. This removes the alignment and spreads the energy of the transient over the whole buffer. The magnitudes are left alone, so the total energy and the long-term spectrum both stay the same.

![A decaying snare, an even texture, and their overlapping spectra](/docs/assets/images/projects/SNURRR/posts/smurrr/random-phase.png "300 ms of SNURRR's default snare, its texture, and the spectra of both.")

In this example, the first quarter of the buffer contains 97% of the snare's energy, but only 23% of the texture's. The crest factor also drops from 15.1 dB to 11.4 dB.

![Snare](/docs/assets/audio/snurrr/texture-snare.mp3)
![Texture](/docs/assets/audio/snurrr/texture-snare-texture.mp3)
![Meow](/docs/assets/audio/snurrr/texture-voice.mp3)
![Texture](/docs/assets/audio/snurrr/texture-voice-texture.mp3 "The default snare and a recorded meow, each with the texture that SMURRR generates from it.")

## Transform Length
Randomizing the phases of an STFT frame by frame would not remove the timing, since each frame keeps its own magnitudes. The result would still follow the envelope of the original, with audible artifacts at the frame rate. SMURRR instead runs a single FFT over the full slice, which can be several seconds long.

![STFT frames](/docs/assets/audio/snurrr/frames-stft.mp3)
![Single FFT](/docs/assets/audio/snurrr/frames-single.mp3 "The default snare on repeat with new phases for every 1024-sample frame, and the texture from a single FFT.")

This also allows the texture to loop without a crossfade. The DFT treats its input as periodic, so the last sample of the output leads directly into the first. Note that this only applies to the full length of the transform. The slice is zero-padded to the next power of two, and trimming the texture back to the length of the slice would introduce a discontinuity at the loop point. In the example above, the step between the last and first samples is 0.007 for the full buffer and 0.16 after trimming, so the samplers always loop the full buffer.

![Trimmed loop](/docs/assets/audio/snurrr/loop-trimmed.mp3)
![Full loop](/docs/assets/audio/snurrr/loop-full.mp3 "The texture of a kalimba, looped five times. The trimmed version clicks at every repeat.")

## Seeded Phases
The random phases come from a seeded generator, so a project can regenerate the same texture from the slice and the seed when it loads. The seed also stays the same while the slice is being dragged, which allows the texture to change gradually along with the selection. Generating new phases at each step would result in an unrelated texture every time.

I later added five controls that modify the spectrum between the two transforms, which I cover in [Shaping Random-Phase Textures](/dev/blog/SNURRR-Shaping-Random-Phase-Textures).
