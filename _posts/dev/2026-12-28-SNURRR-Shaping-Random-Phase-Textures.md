---
math: true
title: "SNURRR: Shaping Random-Phase Textures"
date: 2026-12-29
tags: [Audio Programming, DSP, Tech, C++, Tech Overview]
project: "SNURRR"
description: "Five spectral controls for SNURRR's random-phase textures, including partial phase randomization, noise separation, and cross-synthesis."
seo_title: "Shaping Random-Phase Textures: Noise Split, Cross-Synthesis"
image: /docs/assets/images/projects/SNURRR/posts/shaping/shape.png
also_in: [tools]
---

## Overview
SMURRR, the spectral processor in [SNURRR](/dev/projects/2611-snurrr), generates a texture from a slice of audio by keeping its magnitude spectrum and [randomizing its phases](/dev/blog/SNURRR-Random-Phase-Textures). Originally, the only ways to change the result were to move the slice or generate a new random seed. I added five controls that modify the spectrum between the forward and inverse transforms:

- Smear: how far each frequency can move from its original time
- Blur: averages neighboring frequencies
- Tone: isolates either the partials or the noise between them
- Stretch: spreads the partials apart or moves them closer together
- Cross: applies the spectral envelope of another file

![The five controls around the SMURRR key](/docs/assets/images/projects/SNURRR/posts/shaping/shape.png "The five controls, on either side of the SMURRR key.")

The total energy is restored after all of these, so none of them affect the loudness on their own. With every control at its default setting, the output is bit-identical to the unmodified texture.

## Smear
Fully random phases remove all of the original timing. Smear makes this adjustable by limiting the group delay of each frequency, which is the negative slope of phase over frequency:

$$\tau_k = -\frac{N}{2\pi} \left(\varphi_{k+1} - \varphi_k\right)$$

A random phase step of up to one full turn between neighboring bins can delay a frequency by up to the full length of the loop, $$N$$. Limiting this step to a fraction of a turn limits the delay to the same fraction of the loop. SMURRR keeps the original phases and adds a running sum of these limited steps, rather than replacing the phases entirely. At low settings, the transient is still intact and surrounded by a diffuse cloud.

![0%](/docs/assets/audio/snurrr/smear-0.mp3)
![40%](/docs/assets/audio/snurrr/smear-40.mp3)
![75%](/docs/assets/audio/snurrr/smear-75.mp3)
![100%](/docs/assets/audio/snurrr/smear-100.mp3 "A looped snare with increasing amounts of Smear.")

## Blur, Stretch, and Cross
The random phases have no relationship that needs to be preserved, so the magnitudes can be edited freely.

Blur averages the power of neighboring frequencies over a constant width in octaves. Stretch moves each partial away from or toward the strongest one, which makes the spectrum inharmonic. Simply resampling the spectrum would also widen the partials into bands of noise, so each partial is moved as a single piece. Cross takes the spectral envelope from the file loaded in the other sampler.

![Texture](/docs/assets/audio/snurrr/shape-plain.mp3)
![Blur](/docs/assets/audio/snurrr/shape-blur.mp3)
![Stretch](/docs/assets/audio/snurrr/shape-stretch.mp3)
![Cross](/docs/assets/audio/snurrr/shape-cross.mp3 "The texture of a kalimba with each of the controls applied. Cross uses the envelope of a meow.")

## Tone and Noise Separation
Tone separates the partials from the noise floor, and can keep either one. The floor is estimated as the mean of the log power around each bin, which gives the geometric mean of the power. Since the power of noise in each bin is exponentially distributed, this is lower than its arithmetic mean by a factor of $$e^\gamma \approx 1.78$$, so the estimate is multiplied by that factor.

Isolating the noise was more difficult than isolating the partials. In my first implementation, the ringing of the drum was still audible at a low level. The spectral peak of a decaying partial is a Lorentzian, and its wide skirts were being classified as part of the noise floor. The estimate now runs three times, each time excluding the partials that were already found, which removes the remaining ringing.


![Texture](/docs/assets/audio/snurrr/tone-both.mp3)
![Partials](/docs/assets/audio/snurrr/tone-partials.mp3)
![Noise](/docs/assets/audio/snurrr/tone-noise.mp3 "The texture of a snare, followed by both ends of Tone.")