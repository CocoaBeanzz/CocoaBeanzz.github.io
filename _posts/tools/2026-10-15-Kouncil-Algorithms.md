---
math: true
title: "Kouncil: Algorithm Reference"
date: 2026-10-15
updated: 2026-11-26
tags: [Audio Programming, Tech, DSP, Python, Tech Overview]
project: "Kouncil"
description: "Every analysis algorithm in Kouncil, the mastering analyzer: loudness, dynamics, spectral, perceptual, stereo, codec simulation and render QC."
seo_title: "Audio Analysis Algorithms: LUFS, True Peak, Dynamics, Codecs"
image: /docs/assets/images/projects/kouncil/product/chart_resonances.jpg
also_in: [dev]
---
{%- assign img = '/docs/assets/images/projects/kouncil/product/' | relative_url -%}

{% capture list_items %}
Overview
Loudness
Peak and Level
Dynamic Range
Dynamics
Spectral
Perceptual
Stereo
Codec Simulation
Render QC
Methods From Outside Audio
Performance
{% endcapture %}
{% include elements/list.html title="" type="toc" %}

#### Overview
[Kouncil](/tools/projects/2610-kouncil) is a desktop mastering analyzer written in Python (NumPy, SciPy, Matplotlib, Tkinter, ffmpeg). This post lists every measurement it makes and how each one is computed. Window sizes, thresholds and formulas are the ones in the code.

Frame sizes are given in samples at 44.1 kHz. At other sample rates a frame keeps the same length in time (4096 samples becomes 4458 at 48 kHz), so a file measures the same at any rate. With fixed sample counts, a 48 kHz copy of a master with heavy sub-bass read up to 7 points less harsh than the 44.1 kHz original, because the shorter frame leaked more bass above 80 Hz.

Every figure reads both channels. Levels and envelopes take the mean power of the two channels, spectra the mean of their power spectra, and peaks the louder channel. Kouncil used to measure most things on the mono sum `(L+R)/2`, which is what a phone speaker plays, not the master. Anything out of phase between the channels cancelled before it was measured, so a wide master read up to 1.6 dB quieter, its tonal balance was off by up to 3 dB in some bands, and harshness by up to 8.5 points. I found it on one of my own tracks, which is out of phase through the low mids. The band correlation chart said 6 dB disappears there in mono, and the spectrum, measured on the sum, showed nothing missing. Mono is still measured where it's the question being asked, in mono compatibility and the correlation figures.

Thresholds that decide whether a value is flagged were set from measured masters, not from rules of thumb: the reference library behind the genre profiles, 3,020 released tracks across 85 genres. Where this page gives a "typical" range, that is where it comes from.

<img src="{{ img }}tab_overview_playing.jpg" alt="Kouncil Overview tab">

### **Loudness**

All loudness follows ITU-R BS.1770-4 / EBU R128, the measurement streaming services normalize to. It is tested against EBU Tech 3341 (a stereo 997 Hz sine at −23 dBFS reads −23.0 LUFS) and checked against ffmpeg's `ebur128` filter on real tracks.

#### K-Weighting
Two biquads per channel: a high shelf (1681.97 Hz, +4.0 dB, Q 0.7072) and a high-pass (38.135 Hz, Q 0.5003). The standard only publishes coefficients at 48 kHz, so Kouncil takes the analog prototypes behind them through the bilinear transform at the file's own rate. That reproduces the published values exactly at 48 kHz and the same curve at 44.1, 96 or anything else. The weighted signal is computed once and shared by every loudness measure.

#### Integrated Loudness (LUFS-I)
1. 400 ms blocks, 100 ms hop
2. Block power = mean square over time, summed over channels
3. Absolute gate at −70 LUFS
4. Relative gate 10 LU below the mean of what survived
5. Loudness in LUFS is $$-0.691 + 10 \log_{10}(\operatorname{mean}(\text{gated blocks}))$$

#### Short-term and Momentary
The same block power at 3 s / 1 s hop (short-term) and 400 ms / 100 ms hop (momentary), ungated, as time series. The momentary series also carries a gate flag per block (silent, audible but excluded, counted) for the loudness distribution chart.

#### Loudness Range (LRA)
Short-term values, absolute gate at −70 LUFS, relative gate 20 LU below the mean, then the 95th minus the 10th percentile.

<img src="{{ img }}chart_loudness_overview.jpg" alt="Loudness distribution with the relative gate, integrated level and target marked">

### **Peak and Level**

- **RMS**: $$20 \log_{10} \sqrt{\operatorname{mean}(x^2)}$$ over both channels' samples, no weighting.
- **Sample peak**: $$20 \log_{10} \max \lvert x \rvert$$.
- **True peak (dBTP)**: 4x polyphase upsampling (`scipy.signal.resample_poly`), then the maximum. Catches the inter-sample peaks that sample peak misses and that a lossy decoder will reproduce.
- **Crest factor**: peak dBFS minus RMS dBFS.
- **DC offset**: mean sample value as a percentage of full scale.
- **Clipping**: count of samples at or above ±0.9999.
- **Waveform density**: the track in 2,000 columns, each a histogram of both channels' samples over 96 levels from −1 to +1, scaled to the column's densest level and stored as $$255 \sqrt{\text{count} / \text{max}}$$. The waveform is shaded by it, so a limited passage fills up to the ceiling while a sparse one that peaks just as high stays a bright line near zero. A setting switches back to the plain min/max outline.

Every level figure is measured on the file as delivered, before any analysis normalization is applied to the spectral and stereo stages.

### **Dynamic Range**

- **DR**: mean over 3 s non-overlapping chunks of each chunk's peak-to-RMS in dB, per channel, then averaged across the two.
- **PLR**: true peak minus integrated loudness. A direct read of how hard the limiter works.
- **PSR**: per 3 s block (1 s hop), peak minus short-term loudness, then the 90th percentile. This catches a single over-limited section that a whole-track PLR averages away.

### **Dynamics**

These describe the shape of the dynamics rather than the level.

#### Crest Factor Timeline
Peak-to-RMS per 500 ms window, so you can see where transients survive and where they were flattened.

#### Band Dynamics
STFT (4096-point Hann, 50% overlap) summed into 7 bands from Sub to Air. Per band: crest as max minus mean of the band's dB level, and micro-dynamics as the standard deviation of the frame-to-frame change. Shows which part of the spectrum lost its movement, which is what you tune a multiband limiter against.

#### Micro-Dynamics
RMS envelope in 50 ms hops, in dB, absolute difference between neighboring frames, smoothed with a 0.5 s rolling mean. A low average means short-term amplitude movement (articulation, groove) has been limited out.

#### Transient Profile and Density
Positive spectral flux on a 2048-point STFT (hop 1024): $$\text{flux} = \sum \max(0, \lvert X[n] \rvert - \lvert X[n-1] \rvert)$$, normalized to its maximum. Peaks above 0.3 are onsets, and onsets per second is the transient density.

#### Attack Slopes
For each onset (deduplicated within 50 ms), a 2 ms-hop RMS envelope over a 20 ms window (5 ms before, 15 ms after), and $$\text{slope} = (\text{max dB} - \text{min dB}) / \text{window ms}$$. The median is reported in dB/ms. Two tracks can have the same crest factor and very different attacks; this tells them apart.

#### Section Contrast
K-weighted loudness of 8 s sections, silence below −60 LUFS dropped, then P95 minus P5. The verse-to-chorus arc in one number.

#### Envelope Modulation Spectrum
RMS envelope at 10 ms hops, in dB, mean removed, then an FFT of the envelope itself, kept over 0.5 to 20 Hz. A flat result means the limiter took the movement out. A narrow peak at 2 to 4 Hz is usually a compressor pumping on the kick. Modulation depth is the standard deviation of this spectrum.

<div class="row">
<div class="col" style="min-width:300px;">
<img src="{{ img }}chart_crest_timeline.jpg" alt="Crest factor timeline">
</div>
<div class="col" style="min-width:300px;">
<img src="{{ img }}chart_modulation.jpg" alt="Envelope modulation spectrum">
</div>
</div>

### **Spectral**

#### Average Spectrum
4096-point Hann FFT of each channel, 50% overlap, power averaged over both channels and all frames and normalized by FFT size. 10.8 Hz bins are too coarse for the low end, so below a join frequency the curve comes from a 32768-point FFT of the same signal (1.35 Hz bins instead of 10.8) and is crossfaded into the coarse one. Both are density-matched, so broadband content sits at the same level in each.

#### Tonal Balance
8192-point FFT, power summed into 8 mastering bands, in dB, normalized so the Bass band (120 to 250 Hz) is 0 dB. Compared against the active profile's range for each band.

#### Spectral Tilt
Least-squares fit of $$\text{dB} = \text{slope} \cdot \log_2 f + b$$ over 100 Hz to 16 kHz, in dB/octave. Pink noise is −3. The fitted line is drawn over the spectrum.

#### Resonance Detection
1. Up to 200 frames of 8192-point spectra across the track, 60 Hz to 18 kHz
2. Each frame against its own baseline: a running median one octave wide on a log-frequency grid, so the window is the same musical width at 100 Hz as at 10 kHz
3. Prominence per frame = frame minus baseline, then the median over frames
4. Peaks above 7 dB
5. Drop a peak that is line narrow and part of a harmonic series with two or more peaks of similar strength
6. Top 10

Step 3 is what makes this usable on music. A resonance (an EQ boost, a room mode, a ringing drum) raises its frequency in every frame. A note's partials stand up only while the note plays, so the median over time removes them. Step 5 catches the notes that sound most of the track, like a pad on the key center: their partials are spectral lines in a harmonic series, and a resonance is a lone bell.

The prominence isn't weighted by hearing sensitivity, so it reads close to the boost's own gain in dB. Tested by multiplying peaking-EQ boosts into the spectra of the reference library's tracks, a +12 dB boost is found 81% of the time, and 87 to 100% of the time from 2 kHz up, at about 0.8 false reports per released master.

#### Resonance Map
The same detection per 2 s window (0.5 s hop) with a hard 6 dB gate, plus the tilt per window. Drawn as a frequency-by-time heatmap with the tilt line over it, so a resonance can be found in the arrangement, not just in the average.

<div class="row">
<div class="col" style="min-width:300px;">
<img src="{{ img }}chart_spectrum.jpg" alt="Average spectrum with tilt line">
</div>
<div class="col" style="min-width:300px;">
<img src="{{ img }}chart_tonal_balance.jpg" alt="Tonal balance against profile range">
</div>
</div>
<img src="{{ img }}chart_resonances.jpg" alt="Resonance map with spectral tilt over time">

### **Perceptual**

#### Sensitivity Curve
An A-weighting approximation of the equal-loudness contours:

$$R_A(f) = \frac{12194^2 f^4}{(f^2 + 20.6^2)\sqrt{(f^2 + 107.7^2)(f^2 + 737.9^2)}\,(f^2 + 12194^2)}$$

$$\text{weight}_\text{dB} = 20 \log_{10} \frac{R_A(f)}{R_A(1\text{ kHz})}$$

For the resonance map it becomes a multiplier, $$1 + 0.05 \cdot \operatorname{clip}(\text{weight}_\text{dB}, -10, 10)$$. For listening-level comparisons the curve is scaled by $$(85 - \text{SPL}) / 45$$, since the contours flatten as playback gets louder.

#### Harshness
Weighted power in 2 to 5 kHz over weighted power in 80 Hz to 16 kHz, mapped from its typical range (0.12 to 0.45) onto 0 to 100. Tilt is broadband; this targets the band where the ear canal adds about 6 dB of its own.

#### Low-Volume Translation
The average spectrum weighted at 85 dB SPL and at 65 dB SPL, each normalized to its own mean, and $$\text{score} = 100 - 12.5 \cdot \operatorname{RMS}(\text{difference})$$. A mix that depends on sub and air drops out at low volume and scores low.

#### Perceptual Dynamic Range
Weighted level per 3 s chunk (FFT, weighted, summed), silence dropped, P95 minus P5. A track whose dynamics all live in the sub reads as DR8 but sounds flat; this number agrees with the ear.

### **Stereo**

- **Correlation**: Pearson correlation of L and R, whole track and per 500 ms window.
- **Width by frequency**: $$S^2 / (M^2 + S^2)$$ per FFT bin with $$M = (L+R)/2$$, $$S = (L-R)/2$$. 0 is mono, 0.5 fully decorrelated, above 0.5 anti-phase.
- **Width heatmap**: the same ratio per STFT frame (2048, 0.5 s hop, up to 16 kHz).
- **Mono compatibility**: $$20 \log_{10}(\operatorname{RMS}(\text{mono}) / \operatorname{RMS}(\text{stereo}))$$ for the full band and below 120 Hz.
- **Mid/Side spectrum**: separate average spectra of M and S, with the same low-end join as the main spectrum. Where S exceeds M is filled as a warning.
- **L/R balance by band**: $$10 \log_{10} \sum L^2 - 10 \log_{10} \sum R^2$$ per tonal band, on a fixed ±6 dB axis so a 0.1 dB difference doesn't look like a hard pan.
- **Phase correlation by band**: $$\sum \operatorname{Re}(L \bar{R}) / \sqrt{\sum \lvert L \rvert^2 \sum \lvert R \rvert^2}$$, the frequency-domain Pearson correlation per band.
- **Band correlation over time**: the same sum per band, accumulated over the non-overlapping 4096-point frames of each 1 s window (longer windows for long tracks, at most 400). A band with almost no energy in a window (under 10⁻⁶ of its loudest window, or 10⁻⁷ of the loudest band) is left empty, not read as mono. I added it because broadband correlation is weighted by energy, so the kick and bass decide it, and wide synths over a mono low end barely moved it.
- **M/S level**: RMS of M and of S in dBFS and their difference.
- **Goniometer**: about 6,000 points of `S` against `M` (both scaled by 0.7071).

<div class="row">
<div class="col" style="min-width:300px;">
<img src="{{ img }}chart_stereo_by_freq.jpg" alt="Stereo width by frequency">
</div>
<div class="col" style="min-width:300px;">
<img src="{{ img }}chart_phase_corr_band.jpg" alt="Phase correlation by band">
</div>
</div>
<img src="{{ img }}chart_stereo_by_time.jpg" alt="Band correlation over time">

### **Codec Simulation**

Rather than model codec damage, Kouncil runs the track through real encode and decode round-trips with a bundled ffmpeg and measures the difference.

| Version | Stands in for |
|---|---|
| AAC 128 | web players, free tiers |
| AAC 256 | Apple Music, YouTube Music, Spotify Premium |
| Vorbis 160 | Spotify's apps at normal quality |
| Opus 128 | YouTube, Discord |
| MP3 320 | SoundCloud, downloads, CDJs |
| SBC 192 | baseline Bluetooth |
| Vorbis 160 → SBC 192 | Spotify over Bluetooth |
| AAC 256 → AAC 256 | streaming AAC re-encoded for AirPods |

Chains feed the decoded output of the first codec into the second and are measured against the original, so the error is the whole listener path.

#### Alignment
Every figure below is a difference, so the decoded audio has to line up with the source to the sample. The lag is found by cross-correlating a stretch from the middle of the track (time-delay estimation, as in sonar), then the decode is shifted. ffmpeg already strips the priming delay of AAC, MP3 and Opus; raw SBC comes back 73 samples late and short, which this catches.

#### Error Measurements
With $$\text{error} = \text{original} - \text{decoded}$$:

- **Error spectrum**: average power spectrum of the error against the original's.
- **Masking threshold**: a simplified Moore-Glasberg spreading model. Frequencies to Bark, absolute threshold of hearing, and one masker per quarter Bark spread at +25 / −40 dB per Bark less 14 dB, computed as one broadcast `(n_freq, n_maskers)` array. Error above the threshold is audible; error below it is masked.
- **Error timeline**: error RMS per 16 ms frame. The top 5 frames are reported as timestamps.
- **Pre- and post-echo**: at each onset (flux above its 75th percentile), error RMS in 5 to 50 ms before and after, flagged when it is 6 dB over the track's baseline error.
- **True peak delta**: dBTP of the decode minus dBTP of the original. Codecs raise peaks, which is why delivery specs ask for −1 dBTP and not 0.
- **Transient fidelity**: median ratio of decoded to original spectral flux at up to 30 onsets, as a percentage.
- **Quiet noise floor**: error RMS in 100 ms segments at least 10 dB below the track's median level.
- **Stereo collapse**: $$20 \log_{10}(\operatorname{RMS}(\text{error side}) / \operatorname{RMS}(\text{error mid}))$$.
- **Spectral centroid shift**: per-frame centroid of the decode minus the original's, in Hz.
- **Stereo width shift**: change in $$S^2 / (M^2 + S^2)$$ per 500 ms window, with the worst moment's time.
- **Block artifacts**: autocorrelation of the error timeline (median removed) at exactly the AAC and MP3 frame lengths, 1024 and 1152 samples. Above 2.0 the error repeats at the frame period, and frames 3 dB over the median at that spacing are reported.

#### Consistency
For each of six figures a master can actually change (transient fidelity, stereo collapse, true peak delta, noise floor, centroid shift, width shift), the spread across the six single codecs scored as $$100 \cdot (1 - \text{spread} / \text{reference range})$$, averaged into one 0 to 100 score. How much top end a codec keeps is not in it: that is the codec's bandwidth, the same for every master.

<img src="{{ img }}chart_codec_error_spectrum.jpg" alt="Codec error spectrum against the masking threshold">
<img src="{{ img }}chart_codec_artifacts.jpg" alt="Codec artifact timeline">

### **Render QC**

Checks for mistakes in the bounce itself rather than in the master.

- **Sample rate and bit depth**: under 44.1 kHz, non-standard rates, 8-bit, and lossy sources are flagged. Bit depth is read from the WAV header before decoding.
- **Head and tail silence**: from 20 ms RMS frames against −60 dBFS.
- **Premature cutoff**: the last 200 ms is loud (above −30 dBFS) and the final 20 ms is 25 dB quieter than it. A fade drops gradually; a cut doesn't.
- **Render glitches**: the marks a buffer underrun leaves, matched bit for bit in every channel. A hold (every channel keeps one value for 32 samples or more, shorter than a dropout) or a repeat (a stretch of 32 to 8192 samples, a power of two, equal to the stretch before it). Each needs audible audio on both sides and a jump into or out of it, because music holds exact values too (silence before the first note, a hard gate, a clipped top) but reaches them smoothly. Holds at the track's clipped level don't count. A lossy file is reported as not checked.
- **Dropouts**: runs of 20 ms frames under −60 dBFS lasting 50 to 500 ms, with audio above −40 dBFS for 500 ms on both sides.
- **DC spike**: a 1 s block whose mean departs from the track's mean by more than 0.03.

### **Methods From Outside Audio**

A few of these came from other fields where the problem turned out to be the same one.

- **Resonance detection is spectroscopy's baseline subtraction** (a running median under narrow lines) with **prominence** from topography. What it needed on top was a way to tell a resonance from a note: a resonance belongs to the channel and is in every frame, a note belongs to the signal and comes and goes, so the prominence kept is the median over time.
- **Profiles are reference intervals**, the way a lab's "normal range" is the central span of a healthy population. Ranges come from robust statistics: median, 10% trimmed mean, percentiles and Tukey fences, so one odd record can't stretch a genre's range.
- **Block artifact detection is a blocking metric** from image and video compression, in one dimension.
- **The envelope modulation spectrum** borrows the modulation transfer function behind the Speech Transmission Index (Houtgast and Steeneken), applied to a limiter instead of a room.
- **Codec alignment is time-delay estimation** from sonar.
- **Timeline downsampling is min-max decimation**, as a digital oscilloscope draws: each bucket keeps its minimum and maximum, so a one-frame spike survives any zoom.

### **Performance**

- **Shared intermediates**: the K-weighted signal, 50 ms RMS envelope, spectral flux and the 4096 and 8192-point average spectra are each computed once and passed to everything that needs them.
- **Vectorized STFT**: frames come from a strided index matrix and one `rfft(axis=1)` call, not a loop.

  ```python
  idx = np.arange(n_fft)[None, :] + (np.arange(n_frames) * hop)[:, None]
  spectra = np.fft.rfft(signal[idx] * window, axis=1)
  ```
- **Matrix Pearson correlation** over all windows at once instead of a `corrcoef` per window.
- **Resonance map** post-processing is one `median_filter` over the whole frame-by-bin array and one matrix multiply against the regression pseudo-inverse for every frame's tilt.
- **Batched windowed power** caps each batch at 50 million elements so long files don't exhaust memory.
- **Parallel stages**: a track's heavy stages run side by side on a worker pool, and batch analysis admits a new track only while enough RAM is actually free, measured live rather than estimated.
- **Playback in its own process**: audio output runs in its own process with shared-memory sources, so analysis and chart drawing never hold up the audio callback.
- **Snapshots** store metrics and every visualization array in a versioned zip (`.ksnap`, NumPy compressed), migrated forward on load, so nothing is ever re-analyzed to be viewed again.
