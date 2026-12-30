---
name: SNURRR
heading: SNURRR
role: Developer (Solo)
in_development: true
math: true
tools: [C++, iPlug2, DSP, VST3]
tags: [Audio, Instrument, Tool]
image: /docs/assets/images/projects/SNURRR/snurrr-sampler-page.png
description: Snare and texture instrument built on spectral phase randomization, with two samplers, a synthesized body and a drum decomposer.
seo_title: "SNURRR: Snare Synth and Texture Plugin (VST3, CLAP, AAX)"
cover: /docs/assets/images/projects/SNURRR/snurrr-sampler-page.png
---

SNURRR is a snare and texture instrument in C++. It randomizes the phase spectrum of a recording to turn it into a steady texture, then layers that texture with a transient, a synthesized body and noise to build a new hit.

It runs as a VST3, VST2, CLAP or AAX plugin and as a standalone app.

## Overview

Every note triggers three layers. Two identical samplers each play a texture, an audio file or synthesized noise, and the Body synthesizes the low end. The signal path is:

`Sampler A + Sampler B + Body → Drive A / Drive B → Six Effects → EQ → Output Envelope`

Each layer has its own envelope, start time, polarity, pan and solo. A common starting point is the attack of a recording in Sampler A, a texture made from its tail in Sampler B, and a tuned resonator underneath.

The interface has three views of the same sound. Layers has the controls of all three layers, the timeline displays them in one graph, and Explore generates variations. The drives, effects and EQ are in a drawer that opens in the first two.

## SMURRR

SMURRR is the spectral processor. It takes a single FFT across the whole selection, keeps the magnitude of every bin and replaces the phase with a random one:

$$Y[k] = |X[k]|\,e^{j\phi_k}, \quad \phi_k \sim U(0, 2\pi)$$

The timing of events in a signal is encoded in the relationship between its phases. Once those are random, the energy of each partial spreads evenly over the length of the selection, and a decaying snare becomes a sustained texture with the same long-term spectrum. The result is one period of a periodic signal, so it loops without a click.

The single transform is essential. An STFT with short frames would keep the timing from frame to frame and add the watery artifacts of a phase vocoder.

![SMURRR page with the source snare on top and the texture below](/docs/assets/images/projects/SNURRR/snurrr-smurrr-page.png "A 1.2-second snare (top) and one period of its texture (bottom). The resonances of the drum stay at the same frequencies, and the decay is gone.")

- **Mono** - Channels are summed before the transform.
- **M/S** - Mid and side get independent phases, which decorrelates left and right.
- **Multi** - All channels share one set of phases, which preserves the stereo image.

The texture updates while the selection is dragged, even under a held note. Half a second of mono audio takes about 2 ms. The phase seed stays fixed during the drag, so only the change in the selection is audible. Rolling a new seed gives another texture with the same magnitudes, and earlier seeds can be recalled. With Auto on, every new texture is played as soon as it is computed.

### Shaping the Spectrum

Five controls edit the spectrum between the forward and the inverse transform. The total energy is restored afterward, so none of them changes the loudness by itself.

- **Smear** - Limits how far each frequency can move away from its original time. At low values the transient remains, surrounded by a diffuse cloud.
- **Blur** - Averages neighboring frequencies, with a constant width in octaves.
- **Tone** - Keeps the partials or the noise floor between them.
- **Stretch** - Moves partials away from the strongest one, or toward it.
- **Cross** - Applies the spectral envelope of the file in the other sampler.

### Spectrogram

Drums need time resolution for the transient and frequency resolution for the fundamental, so the spectrogram computes two FFTs per column. The window below 900 Hz is three times as long as the one above it, with a 240 Hz crossfade around that frequency. Below 1.4 kHz, peaks that stand out from their neighbors get a few dB of extra contrast. I used a similar split for the [average spectrum in Kouncil](/tools/blog/Kouncil-Two-FFT-Sizes).

### Multiple Files

A folder of recordings is processed as a set. Each sampler picks one of the results, lets velocity pick one, ordered by the level of the loudest 50 ms of each file, or changes files with every hit.

![Eight snares processed together, waveforms on top and spectra below](/docs/assets/images/projects/SNURRR/snurrr-batch.png "Eight snares in one sampler. Waveforms (top) and the spectra of their textures (bottom).")

## Sampler Sources

**File** plays the recording as it is, with an optional crossfaded loop. Its speed can be changed independently of the pitch, down to -200%, which plays it backwards.

**SMURRRed** plays the texture through one of two engines. Melt starts the hit with the original recording and crossfades it into the texture.

- **Sample** - Reads the audio directly. Shimmer adds a second read up to 50 cents higher, and Reso emphasizes the texture's own spectral peaks.
- **Partials** - Resynthesizes the texture from its strongest bins with up to 384 sine oscillators per channel. The partials can be shifted by a constant number of Hz, narrowed around one frequency, or weighted by how closely they fit the harmonic series.

![Sampler strip with the Partials engine](/docs/assets/images/projects/SNURRR/snurrr-partials.png "Partials of a snare. Most of the energy is in a cluster around 190 Hz.")

Each oscillator is a point rotated by a fixed angle per sample, which takes four multiplications and no table lookup:

$$x_{n+1} = x_n\cos\omega - y_n\sin\omega, \quad y_{n+1} = x_n\sin\omega + y_n\cos\omega$$

The states of the left partials are stored in one block, followed by the right ones. With the channels interleaved, the compiler couldn't vectorize the loop, and it ran several times slower.

**Noise** has five generators, called White, Filtered, Metallic, Granular and Resonant. White is a sample-and-hold with saturation and bit crushing, Metallic is a cluster of inharmonic oscillators, and Resonant drives four tuned resonators with noise. The knobs are relabeled for each type.

![Two samplers in Noise mode](/docs/assets/images/projects/SNURRR/snurrr-noise.png "Metallic noise in Sampler A and granular noise in Sampler B. The graphs draw the oscillators and the grains.")

A sampler can also be ring modulated by the Body, and Damping lowers a filter's cutoff as the envelope falls.

## Envelopes

Both samplers, the Body and the output each have an envelope with three modes, which are AR, ADSR and ADHR. ADHR holds for a set time instead of waiting for the key to be released, so the length of a hit doesn't depend on the length of the note.

Attack, decay and release each have their own curve, which is bent by dragging the line between two points. The curve $$c$$ ranges from -1 to 1 and sets the exponent of a power function over the progress $$t$$ of the stage:

$$p(t) = \begin{cases} t^{\,20^{c}} & c \geq 0 \\ 1 - (1 - t)^{20^{|c|}} & c < 0 \end{cases}$$

Scaling the exponent geometrically distributes the bend evenly over the range of the control. With a linear scale, most of the change would be in the first few percent.

## Body

The Body has three engines that share their Pitch, Decay, Punch, Drive, Tone and Width controls. Decay is always the time to fall by 60 dB, and Pitch is always the frequency the sound settles at.

- **Modal** - Ten modes of a circular membrane and four of a shell, for snares. The wires are a separate band of noise with its own length and color, and they also excite the modes.
- **Tonal** - One struck resonator with a falling pitch, for drum machine snares, toms and kicks.
- **Swept** - An oscillator with a pitch envelope, for 808-style drums.

![The three Body engines](/docs/assets/images/projects/SNURRR/snurrr-body-engines.png "Modal, Tonal and Swept, with their resonances by frequency (left) and output (right).")

Tonal's saturation originally sat inside the feedback loop of the resonator. There it raised a 55 Hz pitch to as much as 288 Hz and shortened the decay, so it now follows the resonator. In the Modal engine, only the two lowest modes are saturated. Distorting all ten produced enough intermodulation to bury the pitch.

Width is mono compatible. It is generated as a side signal added to one channel and subtracted from the other, so the sum of both doesn't change.

## Timeline

The timeline overlays all layers and the output in one graph, at their actual relative levels. Bars set the start time and level of each layer, and the envelope of the selected one is drawn on top. Each layer is displayed after its drives, since the filters of a drive rotate the phase of the lows by up to 70 degrees at 100 Hz with their default settings.

A movable seam splits the hit into attack and tail. Start times and envelope points that sit on the seam move with it, and the tail can be stretched without changing the attack. With Hold on, the envelopes, decays and pitch curves pause at the seam for as long as a key is down.

### Pitch

Each layer can have a pitch curve of up to 16 points, which snap to notes, and the segments between them can be curved. A layer can also follow the keyboard in the tail only. The attack then starts at its own pitch and reaches the played note at the seam.

![Timeline with a drawn pitch curve on the Body](/docs/assets/images/projects/SNURRR/snurrr-pitch-line.png "A pitch curve on the Tonal engine. The waveform behind it is the rendered output.")

### Phase Cancellation

Two layers can each have a strong low end and still lose level when they are summed. The timeline compares the lows of the sum with the lows each layer would contribute without interference, in steps of 5 ms, and marks the loss in red. Dragging a layer snaps to the start times where the lows add up best.

The phase of the Body's tail can also be rotated separately. Starting the oscillator mid-cycle would click, so the rotation is spread over the attack as a small frequency offset:

$$\Delta\phi = 2\pi\int_0^{t_{seam}} \Delta f(t)\,dt$$

## Sample Reconstruction

Dropping a drum onto the output row of the timeline decomposes it into the three layers.

1. **Tone** - A grid search over pitch, sweep and fall time finds the decaying sine that explains the most energy in the low end. The best match is refined, and its start time and polarity are fitted to the first 120 ms of the waveform. The result is a set of values for the Tonal engine.
2. **Attack** - Tonal is rendered with those exact settings and subtracted from the source. Up to the seam, the residual in Sampler A and the Body add back up to the original.
3. **Texture** - What remains after the seam goes through SMURRR into Sampler B, with an envelope and damping fitted to the decay of the source in eight octave bands.

![A snare after reconstruction, in the timeline](/docs/assets/images/projects/SNURRR/snurrr-take-apart.png "A snare split into its attack (teal), a 187 Hz tone (purple) and a texture (gold). The white line is the fitted envelope of the texture.")

A random signal has some energy near every pitch, so a short noise burst can pass for a tone. The match has to exceed what chance would produce at that length, and sounds without a clear pitch, like hats, are split into attack and texture only.

The first version had tails that were 4.1 dB too quiet on average, measured per frequency band after the first 60 ms. A texture is an average of its source, so one made from a decaying tail is much quieter than the start of that tail. The decay is now flattened before SMURRR and restored by the envelope. Over a test set of snares, synthetic kicks and a hat, the average is now 0.2 dB too quiet, with a typical error of 2 dB per band.

It assumes one tone with one falling pitch. Bass slides, multiple tones and loops aren't handled yet.

## Explore

Explore places the current sound in the center of a map with eight mutations around it. Every point in between is a sound as well, and dragging through the map plays it.

![Explore with eight mutations around the current sound](/docs/assets/images/projects/SNURRR/snurrr-explore.png "Brighter mutations are placed higher and longer ones further to the right.")

To find eight that are worth hearing, 32 candidates are generated and the first 0.6 seconds of each are rendered offline through the same DSP. Each render is reduced to its level in nine octaves and six time ranges. Silent, excessively loud and endless sounds are removed, and the rest are picked one at a time by their distance to those already chosen.

The discs are spectrograms in polar coordinates, with time running outward from the center and frequency from the bottom to the top. A standard STFT smeared the falling pitch of a kick into a wide band. These use the reassignment method, which moves the energy of each bin to its own time and instantaneous frequency.

Undo and Explore share one history, which is stored as a tree. An edit after an undo starts a branch, and the branch before it stays available.

## Variation

Every knob can have a range in which it changes from hit to hit, either at random, as a slow drift or alternating between both ends. Velocity and key can move it as well. Vary scales all of these ranges together, and Catch turns the last hit into the current sound.

Tune, Tail and Mutate shift the whole hit. Tune moves the pitch of every layer, Tail stretches or shortens everything after the seam, and Mutate moves many parameters in one random direction. They edit the actual parameters, and SNURRR stores where each one started. Returning to 0 therefore restores the original values exactly, even for parameters that reached the end of their range.

## Exporting Hits

A bar, the attack or the tail can be dragged out of the window as a 24-bit WAV. Holding Ctrl renders eight takes that differ in everything random, like the starting point in the texture or the variation of the Modal engine.

The file carries the complete state of the plugin in a RIFF chunk of its own, which other software ignores. Dropping the WAV back onto SNURRR can restore the sound that made it, samples included.

## Modular Effect Chain

![Layers with the drawer open, showing both drives, six effects and the EQ](/docs/assets/images/projects/SNURRR/snurrr-drives-and-effects.png "The drawer with the drives, effects and EQ. The layers above it are reduced to one strip and two rows.")

Each drive module takes any combination of the three layers and the other drive as its input. Routing both into each other creates a feedback loop, which stays stable because every shaping curve is bounded. There are six algorithms, filters before and after the curve, and optional 2x or 4x oversampling. "Follow" controls an envelope follower modulating the drive amount by the audio level.

These effects can be reordered:

- **Expander** - Downward expansion and gating.
- **Resonator** - A bandpass peak with a gain that compensates for its bandwidth.
- **Disperser** - Up to 384 allpass stages, which delay the frequencies around the center without changing the magnitude response.
- **Clipper** - Adjustable shape and bias.
- **OTT** - Three bands of upward and downward compression.
- **Space** - A room, a plate and a convolution reverb, blended on a triangular pad.

Each stage of the Disperser depends on the output of the one before it, which normally rules out SIMD. Eight stages are processed at once by having each work on a different sample, one behind the other. All 384 stages take about 1.1% of real time at 48 kHz.

The convolution in Space applies the first 512 taps directly, for zero latency, and the rest as partitioned FFTs. A 1.5-second response takes 1.7% of real time. Direct convolution took 26 times real time.

## Implementation

SNURRR is built on iPlug2, with one codebase for all formats. The DSP and the interface controls don't depend on the plugin and can be reused.

The audio thread never allocates, frees, locks or touches a file. Parameters are atomics, and notes are counters. Buffers are passed over by pointer, and the sending side keeps each one alive until the audio thread has moved on to a later one. An atomic `shared_ptr` seems like the obvious choice for that, but it takes a lock internally and can end up freeing the buffer on the audio thread.

The waveform behind every envelope is a full render of the hit through the same DSP, computed on a background thread with its own processors. The interface is custom drawn, with active controls lighting up the edges and knobs around them.

The FFT, the WAV and AIFF decoders and all of the DSP are written from scratch.
