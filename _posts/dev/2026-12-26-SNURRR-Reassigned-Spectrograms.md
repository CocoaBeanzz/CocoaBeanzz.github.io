---
math: true
title: "SNURRR: Reassigned Spectrograms for Percussion"
date: 2026-12-26
tags: [Audio Programming, DSP, Tech, C++, Tech Overview]
project: "SNURRR"
description: "Using the reassignment method to resolve fast pitch sweeps in the spectrogram of a drum."
seo_title: "Reassigned Spectrograms for Drums and Fast Pitch Sweeps"
image: /docs/assets/images/projects/SNURRR/posts/reassigned/discs.png
also_in: [tools]
---

## Overview
SNURRR's [Explore page](/dev/blog/SNURRR-Explore-Map) represents each sound as a disc, which is a spectrogram in polar coordinates. Time runs outward from the center on a logarithmic scale, and frequency runs from the bottom to the top, mirrored on both sides.

![Six discs, three snares above and three kicks below](/docs/assets/images/projects/SNURRR/posts/reassigned/discs.png "Three snares (top) and three kicks (bottom). The bright arcs in the kicks are their falling fundamentals.")

I originally generated these with a standard STFT, but the pitch envelopes of the kicks were not visible at all. I then tried tracking the fundamental and drawing it on top as a line. This was much easier to read, but it was no longer an accurate spectrogram. The current version uses the reassignment method instead, which sharpens the image using only information that is already in the transform.

## Window Length and Pitch Sweeps
To illustrate the issue, I'll use a sine that falls from 452 Hz to 52 Hz with a time constant of 25 ms, similar to the body of an electronic kick. Separating frequencies around 50 Hz requires a window of about 40 ms, but the pitch of this signal drops by 1.8 octaves within its first 40 ms.

![Falling sine](/docs/assets/audio/snurrr/sweep-sine.mp3)

An STFT places all of the energy within a window at the center of that window, and all of the energy within a bin at the center of that bin. The sweep is therefore smeared across every frequency that it passes through during those 40 ms. Shortening the window reduces the smearing in time, but widens each frequency by the same factor.

![Two spectrograms of the same falling sine. On the left it is a wide band, on the right a thin curve](/docs/assets/images/projects/SNURRR/posts/reassigned/stft-and-reassigned.png "A standard STFT (left) and the reassigned version (right), using the same 40 ms window and a range of 50 dB.")

## Reassignment
A magnitude spectrogram discards the phase of the STFT, which contains the information about where the energy is located within each window and bin. The derivative of phase with respect to frequency gives an offset in time, and the derivative with respect to time gives the instantaneous frequency.

Auger and Flandrin showed in 1995 that both of these can be calculated without numerically differentiating the phase, using two additional transforms of the same frame. $$X_h$$ is the transform with the regular window $$h$$, $$X_{th}$$ uses the window multiplied by time, and $$X_{dh}$$ uses the derivative of the window:

$$\hat{t} = t + \mathrm{Re}\left(\frac{X_{th} \, X_h^*}{|X_h|^2}\right)$$

$$\hat{\omega} = \omega - \mathrm{Im}\left(\frac{X_{dh} \, X_h^*}{|X_h|^2}\right)$$

The energy of each bin, $$\lvert X_h \rvert^2$$, is then drawn at $$(\hat{t}, \hat{\omega})$$ rather than $$(t, \omega)$$. For a stationary sine, an impulse, or a linear chirp, this is the exact position.

## Results
For the STFT, I compared the frequency of the strongest bin with the true frequency at the center of the window. For the reassigned version, I took the average distance between each point and the true frequency at that point's own time, weighted by energy.

| Time | True frequency | STFT peak | STFT error | Reassigned error |
|---|---|---|---|---|
| 10 ms | 320.1 Hz | 334.0 Hz | 0.73 st | 0.41 st |
| 20 ms | 231.7 Hz | 222.7 Hz | 0.69 st | 0.06 st |
| 40 ms | 132.8 Hz | 134.8 Hz | 0.26 st | 0.18 st |
| 80 ms | 68.3 Hz | 70.3 Hz | 0.50 st | 0.15 st |
| 200 ms | 52.1 Hz | 52.7 Hz | 0.20 st | 0.05 st |

The peak of the STFT is already within a semitone, so its accuracy is not the main issue. What makes the sweep difficult to see is the width of the band around that peak, which spans over an octave in the figure above.

## Implementation
### Transforms
Since the input is real, two real signals can be packed into a single complex FFT. Each frame needs three transforms, so every pair of frames takes three complex FFTs in total. A standard STFT would only need one.

### Window Lengths
I use a 40 ms window for the lows, 21 ms from around 700 Hz, and 11 ms from around 3 kHz, with a crossfade between each. Reassignment can't separate two components within the same bin, so the low partials still need the long window.

At the onset of a sound, half of a centered window would only contain the silence before it. To avoid this, the window starts at 15 ms and grows to its full length over the beginning of the sound.

### Drawing
The reassigned points don't line up with the pixel grid, so each point is distributed over its four neighboring cells. The result is then blurred by just under one cell, which fills in the empty cells that would otherwise be left between points.

## Limitations
- The method assumes that there is only one component in each bin. In noise, the reassigned positions cluster around random local maxima, so noise appears grainier than it actually is.
- Two partials within the bandwidth of a single bin interfere with each other, and their energy ends up between or around them.
- Concentrating the energy also raises the peak level of each cell, so the brightness of a line can't be compared directly with a standard spectrogram.

Note that the discs in SNURRR also have a color map, a level curve, and a glowing arc along the edge that indicates the frequency balance of the entire sound. The arc is not part of the spectrogram.

## References
- F. Auger and P. Flandrin, "Improving the readability of time-frequency and time-scale representations by the reassignment method," IEEE Transactions on Signal Processing, vol. 43, no. 5, 1995.
