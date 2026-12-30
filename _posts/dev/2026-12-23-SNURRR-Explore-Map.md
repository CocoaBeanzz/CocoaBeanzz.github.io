---
title: "SNURRR: Exploring Sounds with Mutation"
date: 2026-12-23
tags: [Audio Programming, DSP, Tech, C++, Tech Overview]
project: "SNURRR"
description: "A page for navigating mutations of a sound on a map, which are selected and arranged by analyzing their audio."
seo_title: "Drum Sound Variations: Mutating and Mapping Presets"
image: /docs/assets/images/projects/SNURRR/posts/explore/listened.png
also_in: [tools]
---

## Overview
Explore is a page in [SNURRR](/dev/projects/2611-snurrr) for finding new sounds without adjusting individual parameters. The current sound is placed at the center of a map and surrounded by eight mutations of it. The space between them is interpolated, so dragging across the map plays every sound along the way.

![The Explore page with eight mutations around the current sound](/docs/assets/images/projects/SNURRR/posts/explore/listened.png "Brighter mutations are placed toward the top, and longer ones toward the right.")

## Generating Mutations
Each mutation changes about 40% of the parameters that contribute to the current sound. When I had it change all of them, every mutation ended up at a similar distance from the original with no distinct character of its own. Some mutations also switch a mode, such as the curve of a drive.

![Default snare](/docs/assets/audio/snurrr/mutations-now.mp3)
![Mutation 1](/docs/assets/audio/snurrr/mutations-1.mp3)
![Mutation 2](/docs/assets/audio/snurrr/mutations-2.mp3)
![Mutation 3](/docs/assets/audio/snurrr/mutations-3.mp3)
![Mutation 4](/docs/assets/audio/snurrr/mutations-4.mp3 "Four of the eight mutations from one map around the default snare.")

One of the eight mutations may be labeled Further, which means that it repeats the last step that was taken. This allows a promising direction to be followed over several generations.

## Selection
In the first version, I displayed the first eight mutations that were generated. Some of these were nearly silent, and others were barely distinguishable from the original.

Explore now generates 32 candidates and renders the first 0.6 seconds of each one offline, using the same DSP as the plugin on several background threads. Each render is reduced to its level in nine octaves over six time ranges, for a total of 54 values in dB. The time ranges start at 10 ms and double in length, since most of the character of a drum is in its first few milliseconds.

After discarding any candidates that are silent, excessively loud, or never decay, eight are selected one at a time. Each step picks the candidate that is furthest from its nearest neighbor, out of the original and those that were already selected. I capped the distance to the original at 11 dB, as this would otherwise always favor the most extreme candidates.

## Arrangement
The eight mutations are then assigned to the eight positions on the map, with brighter sounds toward the top and longer sounds toward the right. There are only $$8! = 40{,}320$$ possible arrangements, so I test all of them and keep the best match, which takes a few milliseconds.

## Visual Design
Each sound is represented by a disc containing its spectrogram. Time runs outward from the center, and frequency runs from the bottom to the top along both sides. The size of the disc indicates the length of the sound.

I went through several designs before finding one that fit the rest of the interface. Drawing contours or waveforms around the spectrograms looked superimposed. Glass bubbles with a reflection and a bright rim stood out too much, since nothing else in SNURRR is glossy, and flat discs with an even outline looked like coins.

![Dropped designs with outlines and waveforms around the discs](/docs/assets/images/projects/SNURRR/posts/explore/dropped-outlines.png "Earlier designs, with outlines and waveforms around the discs.")

In the final design, the edge of each disc only lights up at frequencies where the sound has energy, similar to the value arcs around the knobs.

![Discs with lit edges](/docs/assets/images/projects/SNURRR/posts/explore/lit-edges.png "The final design.")

The spectrograms use the reassignment method, which I cover in [Reassigned Spectrograms for Percussion](/dev/blog/SNURRR-Reassigned-Spectrograms).

## History
Explore originally had its own history, which only stored the sounds that mutations were generated from. If I adjusted a sound by hand and then generated new mutations from another one, my adjustments were missing from the history.

Undo and Explore now share a single history, which is stored as a tree. Making a change after an undo starts a new branch rather than discarding the previous one. Returning to a sound also restores the eight mutations that surrounded it.
