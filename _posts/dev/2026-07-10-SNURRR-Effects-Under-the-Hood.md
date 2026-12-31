---
math: true
title: "SNURRR: Effects Under the Hood"
date: 2026-07-10
updated: 2026-12-29
tags: [Audio Programming, DSP, Tech, C++, Tech Overview]
project: "SNURRR"
description: "A walkthrough of SNURRR's six effects and the DSP behind how each of them sounds."
seo_title: "Drum Effects DSP: Resonator, Disperser, Clipper and OTT"
seo_description: "How six drum effects work inside: expander, resonator, disperser, clipper, OTT and space, with level curves and audio examples."
image: /docs/assets/images/projects/SNURRR/posts/effects/disperser.png
also_in: [tools]
---

## Overview
[SNURRR](/dev/projects/2611-snurrr) sends its three layers through two drives and then a chain of six effects. They are tuned for drum hits, where most of the sound is over within 200 ms and the first few milliseconds matter the most.

The default order is:

`Expander → Resonator → Disperser → Clipper → OTT → Space`

The effects can be dragged into any order, which changes the sound considerably. A clipper after the disperser flattens a chirp, while a disperser after the clipper smears the harmonics that the clipper added. An effect that is switched off isn't processed at all. Turning it back on clears its state first, so the end of an old reverb tail never plays.

This article goes through them in that order, with the choices in each algorithm that give it its character.

## Expander
The expander lowers everything below its threshold, which tightens the tail of a drum. A peak follower measures the level, and at the default ratio of 4:1, every dB below the threshold comes out 4 dB below it, down to a limit of 40 dB of reduction.

![Level curve of the expander](/docs/assets/images/projects/SNURRR/posts/effects/expander.png "Output level over input level at the default settings. The dotted line is the unprocessed level.")

The release time is applied twice in series, first in the level detector and then in the gain smoothing. This rounds off the start of the fade, but it also makes the release slower than its number suggests. With 200 ms, the gain barely moved within the length of a snare, so the default is 25 ms.

![Dry](/docs/assets/audio/snurrr/expander-off.mp3)
![200 ms release](/docs/assets/audio/snurrr/expander-200.mp3)
![25 ms release](/docs/assets/audio/snurrr/expander-25.mp3 "The default snare through the expander. At 25 ms, the tail shortens from 195 to 135 ms.")

## Resonator
The resonator is a bandpass filter that rings at a chosen pitch. It uses Andrew Simper's trapezoidal state variable filter, which stays stable at a very high Q and while its frequency is moving.

The sharpness control maps exponentially to a Q between 0.5 and 158. A resonant filter takes about $$2.2\,Q/f$$ seconds to decay by 60 dB, so this one control goes from a broad tone filter to a tuned ring. At 392 Hz, a Q of 8.9 rings for 50 ms and adds a pitch to the attack. A Q of 89 rings for half a second, and the drum mostly acts as an exciter for the note.

![Frequency response of the resonator at three sharpness settings](/docs/assets/images/projects/SNURRR/posts/effects/resonator.png "The response at 392 Hz. The peak grows while the skirts fall.")

A narrower band also lets less of the signal through. Normalizing the peak to 0 dB would make sharp settings nearly silent, and leaving it at its natural gain of $$Q$$ would make them far too loud. I divide the output by $$\sqrt{Q}$$, which is the point where the loudness of noise through the filter remains about the same. The peak still grows with sharpness, so the note comes forward as the rest of the drum recedes.

![Dry](/docs/assets/audio/snurrr/resonator-off.mp3)
![Q 8.9](/docs/assets/audio/snurrr/resonator-q9.mp3)
![Q 89](/docs/assets/audio/snurrr/resonator-q89.mp3 "The default snare through the resonator at 392 Hz with 70% mix.")

## Disperser
The disperser delays low frequencies more than high ones, which turns a transient into a falling chirp. It consists of up to 384 first-order allpass filters in series, all at the same frequency. Each one leaves the magnitude unchanged and rotates the phase, reaching 90° at its center frequency. Across the entire chain, these rotations add up to a frequency-dependent delay.

![Spectrograms of a click, and the same click through 48 and 384 allpasses](/docs/assets/images/projects/SNURRR/posts/effects/disperser.png "A click, and the same click through 48 and 384 allpass stages at 200 Hz.")

The order of the filters defines the shape of the chirp. A second-order allpass has a Q, and at higher settings its delay peaks around the center frequency, which leaves a ringing at that pitch. The delay of a first-order allpass has no peak. It is longest at 0 Hz and falls continuously as the frequency rises, so the result is always a downward sweep, similar to the pitch drop of a drum. With 384 stages at 200 Hz, 2 kHz is delayed by 6 ms, 200 Hz by 306 ms, and the lowest frequencies by about 600 ms.

The frequency can also follow the pitch of the Body layer, so the sweep stays in tune with the drum while either one is adjusted.

![Dry](/docs/assets/audio/snurrr/disperser-dry.mp3)
![48 stages](/docs/assets/audio/snurrr/disperser-48.mp3)
![384 stages](/docs/assets/audio/snurrr/disperser-384.mp3 "The default snare through the disperser at 200 Hz.")

### Processing 384 Stages
Each stage depends on the output of the one before it, so SIMD can't process the same sample through several stages at once. Instead, eight lanes process eight consecutive samples. At step $$t$$, stage $$k$$ processes sample $$t - k$$, and each result moves over by one lane for the next step. With all 384 stages active in stereo, this takes 1.1% of real time at 48 kHz.

## Clipper
The clipper is a memoryless waveshaper with up to 24 dB of gain in front of it. The Shape control blends between three curves:

- **Round** - $$x / (1 + \lvert x \rvert)$$, which bends from the very first sample and never fully flattens
- **Hard** - linear up to full scale, then flat
- **Fold** - $$\sin(\pi x / 2)$$, which turns back down past full scale and adds a new set of harmonics each time the signal crosses over

![Curves of the clipper and the harmonics added by bias](/docs/assets/images/projects/SNURRR/posts/effects/clipper.png "The three curves at 40% drive, and the harmonics of a full-scale sine with and without bias.")

All three curves are symmetric, so they only add odd harmonics. Bias offsets the signal before the curve, which makes one side clip earlier than the other and fills in the even harmonics. The output of the curve at rest is subtracted again, so silence remains at zero.

The output is divided by the highest level that the current curve reaches for a full-scale input. The maximum stays at full scale at any setting, so drive raises everything below it instead. On a snare, that is the body and the tail. The round curve already lifts quiet signals by 6 dB with the drive at zero, which makes it act as a soft compressor.

![Dry](/docs/assets/audio/snurrr/clipper-off.mp3)
![Round](/docs/assets/audio/snurrr/clipper-round.mp3)
![Hard](/docs/assets/audio/snurrr/clipper-hard.mp3)
![Fold](/docs/assets/audio/snurrr/clipper-fold.mp3 "The default snare through the clipper at 70% drive.")

## OTT
This is a three-band compressor modeled after the OTT preset for Ableton's Multiband Dynamics. The bands are split at 200 Hz and 3 kHz with 24 dB per octave Linkwitz-Riley filters to nullify phase shift. Each band is turned down above -24 dB and turned up below -36 dB, both with a ratio of 4:1.

![Level curves of one OTT band at 35% and 100% depth](/docs/assets/images/projects/SNURRR/posts/effects/ott.png "Output level over input level for one band, without the makeup gain.")

Upward compression is what gives OTT its dense, bright sound, as the tail and the noise of the wires come up to the level of the hit. It would do the same to a reverb tail or the noise floor, so the boost is limited to 24 dB and fades out between -70 and -90 dB.

Depth scales the gain change in dB instead of blending the compressed signal with the dry one. At 35%, the ratio is about 1.4:1, so lower settings behave like a gentler compressor. A blend would leave the dry transient untouched on top of a fully compressed signal, and the phase shift of the crossover filters would cause cancellation between the two.

![Dry](/docs/assets/audio/snurrr/ott-off.mp3)
![35% Depth](/docs/assets/audio/snurrr/ott-35.mp3)
![100% Depth](/docs/assets/audio/snurrr/ott-100.mp3)

### Gain Smoothing
Every band is quiet before a hit, so the upward compression has already raised its gain by the time the transient arrives. In my first version, the gain left this boosted range at the release time, and a snare following silence passed through at up to 17 dB over full scale.

The smoothing now only depends on the direction in which the gain is moving. It falls with the attack time and rises with the release time, regardless of which threshold is responsible. The attack is fixed to a tenth of the release, or 0.5 ms by default. This lowered the peak at full depth by 7 dB, and the slower rise is what makes the tail swell after the hit.

## Space
Space runs three reverbs in series:

`Input → Room → Plate → Convolution`

The output is a blend of what comes out of each one. The times below are for the largest size, and the smallest is a tenth of that. Since the plate receives the reflections of the room, and the convolution receives the plate, every stage starts from a signal that is already diffuse. A plate fed directly by a snare needs time to build up its density, and its first echoes can be heard individually.

- **Room** - Eight taps between 5 and 45 ms, followed by four allpasses. The taps on the right come 1 to 3 ms later for width, and a filter at 180 Hz takes the lows out so the reflections don't blur the fundamental of the drum. The feedback is kept low, as the long tails are left to the plate.
- **Plate** - A feedback delay network with four lines of 29, 37, 43 and 53 ms. A Householder matrix mixes the lines with each other without changing their total energy, and a lowpass filter in the loop makes the highs decay first. The delays sway by half a millisecond at 0.11 to 0.31 Hz, which keeps the tail from settling into a metallic ring. The lines on the right are up to 7% longer or shorter than those on the left.
- **Convolution** - Any audio file as an impulse response.

![Dry](/docs/assets/audio/snurrr/space-off.mp3)
![Room](/docs/assets/audio/snurrr/space-room.mp3)
![Plate](/docs/assets/audio/snurrr/space-plate.mp3 "A short rimshot through the room and the plate at the largest size with 85% mix, matched in level.")

### Convolution Without Latency
Direct convolution with a 1.5-second stereo impulse response took 26 times as long as real time. The usual solution is uniform partitioned convolution, which splits the impulse response into blocks and applies each of them as a product of FFTs. With a block size of 512 samples, this would also add 512 samples of latency, which is not acceptable for a drum. I apply the first 512 taps directly in the time domain and use the partitioned FFTs for the rest, resulting in no added latency at 1.7% of real time.

### Decay
The decay control multiplies the impulse response by an exponential. Normally, this would require computing the spectrum of each partition again whenever the control moves. For the tap at $$pB + j$$, where $$p$$ is the partition, $$B$$ is the block size, and $$f$$ is the decay constant, the exponential can be separated into two factors:

$$e^{-(pB + j)/f} = e^{-pB/f} \cdot e^{-j/f}$$

The first factor is a single gain for each partition. In a convolution, $$j$$ is the difference between the output and input positions, so the second factor can be split again into a gain applied to the input block and another applied to the output block. The spectra never have to be recomputed, which allows the decay to be automated.

![Dry](/docs/assets/audio/snurrr/reverb-dry.mp3)
![25% Decay](/docs/assets/audio/snurrr/reverb-short.mp3)
![75% Decay](/docs/assets/audio/snurrr/reverb-room.mp3 "The default snare with a recorded clap in a room as the impulse response.")
